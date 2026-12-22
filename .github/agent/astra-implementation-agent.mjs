import fs from "node:fs/promises";

const API = "https://api.github.com";
const [OWNER, REPO] = (process.env.GITHUB_REPOSITORY || "").split("/");
const TOKEN = process.env.GITHUB_TOKEN;
const API_KEY = process.env.TYLERTOKENS_API_KEY;
const ISSUE_NUMBER = Number(process.env.ISSUE_NUMBER);
const MODEL_URL = "https://tyler-tokens.life/v1/chat/completions";

if (!OWNER || !REPO || !TOKEN || !API_KEY || !Number.isInteger(ISSUE_NUMBER) || ISSUE_NUMBER < 1) {
  throw new Error("Missing required environment variables.");
}
const headers = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28"
};
async function gh(path, options = {}) {
  const response = await fetch(`${API}/repos/${OWNER}/${REPO}/${path}`, {
    ...options,
    headers: { ...headers, ...(options.headers || {}), ...(options.body ? { "Content-Type": "application/json" } : {}) }
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(`GitHub API ${response.status}: ${raw.slice(0, 1200)}`);
  return raw ? JSON.parse(raw) : {};
}
const MAX_ROUNDS = 20;
const MAX_TOTAL_TOKENS = 100_000;
const MAX_WRITE_OPERATIONS = 3;
let writeOperations = 0;
const MAX_COMPLETION_TOKENS = 4_096;
const MAX_READ_CHARS = 24_000;
const MAX_TOOL_RESULT_CHARS = 12_000;
let totalPromptTokens = 0;
let totalCompletionTokens = 0;
let totalEstimatedTokens = 0;

const MIN_REQUEST_INTERVAL_MS = 4_000; // 15 requests/minute maximum per runner
const MAX_MODEL_RETRIES = 3;
const BASE_RETRY_DELAY_MS = 15_000;
const MAX_RETRY_DELAY_MS = 120_000;
let lastModelRequestAt = 0;

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function paceModelRequest() {
  const wait = MIN_REQUEST_INTERVAL_MS - (Date.now() - lastModelRequestAt);
  if (wait > 0) await sleep(wait);
  lastModelRequestAt = Date.now();
}

function retryDelay(response, attempt) {
  const retryAfter = response.headers.get("retry-after");
  let serverDelay = 0;
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds)) serverDelay = Math.max(0, seconds * 1000);
    else {
      const date = Date.parse(retryAfter);
      if (Number.isFinite(date)) serverDelay = Math.max(0, date - Date.now());
    }
  }
  const exponential = BASE_RETRY_DELAY_MS * (2 ** attempt);
  const jitter = Math.floor(Math.random() * 2_000);
  return Math.min(MAX_RETRY_DELAY_MS, Math.max(serverDelay, exponential) + jitter);
}

async function model(messages, tools) {
  // Estimate the full next request before sending it. Reserve the maximum response
  // allowance so a single request cannot overshoot the run budget unnoticed.
  // Base64 image payloads are not billed as ordinary text tokens. Keep the
  // preflight estimate bounded by replacing data URLs with a compact marker.
  const estimatePayload = JSON.stringify({ messages, tools }).replace(/data:image\\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/g, "[IMAGE_PAYLOAD]");
  const estimatedPrompt = Math.ceil(estimatePayload.length / 3) + messages.reduce((n, m) => n + (Array.isArray(m.content) ? m.content.filter(p => p.type === "image_url").length * 1800 : 0), 0);
  const projectedTotal = totalEstimatedTokens + estimatedPrompt + MAX_COMPLETION_TOKENS;
  if (projectedTotal > MAX_TOTAL_TOKENS) {
    throw new Error(`Preflight token budget stop: projected ${projectedTotal} > ${MAX_TOTAL_TOKENS}; request was not sent.`);
  }

  const body = JSON.stringify({
    model: "gpt-6.3-astra",
    messages,
    tools,
    tool_choice: "auto",
    max_tokens: MAX_COMPLETION_TOKENS
  });

  for (let attempt = 0; ; attempt++) {
    await paceModelRequest();
    let response;
    try {
      response = await fetch(MODEL_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
        body
      });
    } catch (error) {
      if (attempt >= MAX_MODEL_RETRIES) throw error;
      const delay = Math.min(MAX_RETRY_DELAY_MS, BASE_RETRY_DELAY_MS * (2 ** attempt));
      console.warn(`TylerTokens network error; retry ${attempt + 1}/${MAX_MODEL_RETRIES} in ${Math.ceil(delay / 1000)}s.`);
      await sleep(delay);
      continue;
    }

    const raw = await response.text();
    if (response.ok) {
      const data = JSON.parse(raw);
      const usage = data.usage || {};
      const prompt = Number(usage.prompt_tokens) || 0;
      const completion = Number(usage.completion_tokens) || 0;
      totalPromptTokens += prompt;
      totalCompletionTokens += completion;
      const accounted = prompt + completion || estimatedPrompt + MAX_COMPLETION_TOKENS;
      totalEstimatedTokens += accounted;
      console.log(`TOKEN_USAGE prompt=${prompt || "estimated:" + estimatedPrompt} completion=${completion || "estimated ceiling:" + MAX_COMPLETION_TOKENS} total=${totalEstimatedTokens}`);
      return { message: data.choices?.[0]?.message, usage };
    }

    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt >= MAX_MODEL_RETRIES) {
      throw new Error(`TylerTokens HTTP ${response.status}: ${raw.slice(0, 1000)}`);
    }
    const delay = retryDelay(response, attempt);
    console.warn(`TylerTokens HTTP ${response.status}; retry ${attempt + 1}/${MAX_MODEL_RETRIES} in ${Math.ceil(delay / 1000)}s.`);
    await sleep(delay);
  }
}
const issue = await gh(`issues/${ISSUE_NUMBER}`);
const TASK = `Репозиторий: ${OWNER}/${REPO}. Issue #${ISSUE_NUMBER}: ${issue.title}\n\nОписание задачи:\n${issue.body || "(описание отсутствует)"}`;
const branch = `astra/issue-${ISSUE_NUMBER}`;
const mainRef = await gh("git/ref/heads/main");
try {
  await gh("git/refs", { method: "POST", body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: mainRef.object.sha }) });
} catch (error) {
  if (!String(error).includes("Reference already exists")) throw error;
}

const allowed = (path) =>
  /^(viewer|scripts|docs|assets[/]generated)\/[A-Za-z0-9._/-]+$/.test(path) ||
  path === "package.json";
const tools = [
  { type: "function", function: { name: "list_repo_files", description: "List repository paths and sizes.", parameters: { type: "object", properties: { path_prefix: { type: "string" } }, additionalProperties: false } } },
  { type: "function", function: { name: "read_repo_image", description: "Read and visually inspect a repository image (JPEG/PNG/WebP), including screenshots saved in the repository. Returns an image to your vision input, not a textual description. Use for the reference and any committed rendered evidence. Maximum 2 MB.", parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false } } },
  { type: "function", function: { name: "read_repo_file", description: "Read a UTF-8 text file ONCE (at most twice only for a targeted section). Do not reread files already inspected; proceed to implementation. Binary GLB/JPEG/MOV files cannot be read with this tool.", parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false } } },
  { type: "function", function: { name: "write_repo_file", description: "Create or update a UTF-8 text file on your isolated branch. Only viewer/, scripts/, docs/, assets/generated/ and package.json are writable. No deletes, workflow changes, secrets, or binary files. Preserve existing source assets.", parameters: { type: "object", properties: { path: { type: "string" }, content: { type: "string" }, message: { type: "string" } }, required: ["path", "content", "message"], additionalProperties: false } } }
];

async function runTool(name, args) {
  if (name === "list_repo_files") {
    const tree = await gh(`git/trees/${branch}?recursive=1`);
    if (tree.truncated) throw new Error("Repository tree response was truncated.");
    return tree.tree.filter(x => x.type === "blob" && x.path.startsWith(args.path_prefix || "")).slice(0, 160).map(x => ({ path: x.path, size: x.size ?? null }));
  }
  if (name === "read_repo_image") {
    const path = String(args.path || "");
    if (!path || path.startsWith("/") || path.includes("..") || !/\\.(jpe?g|png|webp)$/i.test(path)) throw new Error("Invalid image path or unsupported format.");
    const file = await gh(`contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(branch)}`);
    if (file.type !== "file" || file.encoding !== "base64") throw new Error("Image is not available as a regular repository file.");
    const bytes = Buffer.from(file.content, "base64");
    if (!bytes.length || bytes.length > 2_000_000) throw new Error("Image exceeds the 2 MB vision-input limit.");
    const ext = path.toLowerCase().split(".").pop();
    const mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
    return { path, __image_url: `data:${mime};base64,${bytes.toString("base64")}`, bytes: bytes.length };
  }
  if (name === "read_repo_file") {
    const path = String(args.path || "");
    if (!path || path.startsWith("/") || path.includes("..")) throw new Error("Invalid path.");
    const count = readCounts.get(path) || 0;
    if (count >= MAX_READS_PER_PATH) return { path, error: "READ_LIMIT: This file was already inspected twice. Stop reading and implement using the evidence collected." };
    readCounts.set(path, count + 1);
    const file = await gh(`contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(branch)}`);
    if (file.type !== "file" || file.encoding !== "base64") throw new Error("Not a regular text file.");
    const bytes = Buffer.from(file.content, "base64");
    if (bytes.length > 150_000 || bytes.includes(0)) throw new Error("Binary or oversized file blocked.");
    const text = bytes.toString("utf8");
    return { path, content: text.length > MAX_READ_CHARS ? text.slice(0, MAX_READ_CHARS) + "\\n[TRUNCATED: read a narrower section]" : text, sha: file.sha };
  }
  if (name === "write_repo_file") {
    if (writeOperations >= MAX_WRITE_OPERATIONS) throw new Error(`IMPLEMENTATION_LIMIT: ${MAX_WRITE_OPERATIONS} write operations reached; stop and report remaining defects.`);
    const path = String(args.path || "");
    if (!allowed(path) || path.includes("..") || path.startsWith(".")) throw new Error("Write path is outside the allowlist.");
    const body = String(args.content ?? "");
    if (Buffer.byteLength(body, "utf8") > 500_000 || body.includes("\u0000")) throw new Error("Content too large or binary.");
    let sha;
    try {
      const existing = await gh(`contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(branch)}`);
      sha = existing.sha;
    } catch (error) {
      if (!String(error).includes("404")) throw error;
    }
    const result = await gh(`contents/${path.split("/").map(encodeURIComponent).join("/")}`, {
      method: "PUT",
      body: JSON.stringify({
        message: String(args.message).slice(0, 120),
        content: Buffer.from(body, "utf8").toString("base64"),
        branch,
        ...(sha ? { sha } : {})
      })
    });
    writeOperations++;
    return { path, commit: result.commit?.sha, status: sha ? "updated" : "created", write_operations_remaining: MAX_WRITE_OPERATIONS - writeOperations };
  }
  throw new Error(`Tool not allowed: ${name}`);
}

const system = `Ты — инженерный агент VAST-NEW. Выполни актуальное задание из GitHub Issue #${ISSUE_NUMBER}; текст Issue является единственным источником требований. Не подменяй визуальную проверку успешным CI или созданием JSON. Входной референс реально прикладывается к vision-capable chat request; если провайдер отвергает image_url, заверши запуск с явной ошибкой, не продолжай слепую реализацию.

План работы:
1. Кратко изучи структуру viewer, существующий preset/rig diagnostics и reference assets. Не делай повторных полных сканирований; каждый файл читай максимум два раза. Не трать раунды на диагностические отчёты без продвижения.
2. Для Issue #27 runner прикладывает references/IMG_1563.jpeg к первому запросу как реальное vision-изображение. Обязательно осмотри его пиксели. Для дополнительных изображений, сохранённых в репозитории (включая screenshots), вызывай read_repo_image и анализируй полученное изображение визуально. Не утверждай, что видел изображение, если инструмент его не вернул. GLB/MOV остаются недоступными как изображения; используй текстовые diagnostics для rig hierarchy.
3. Разрешено калибровать wrapper/root transforms только в isolated viewer. Разрешено создавать/обновлять pose preset и необходимую viewer/scripts/docs поддержку. Не меняй исходные GLB/JPEG/MOV, runtime, geometry, bind pose; не добавляй IK, animation, speculative landmarks. Не трактуй L/R в bone names как анатомические стороны без подтверждения.
4. Стремись к естественному двуручному хвату: ведущая рука на pistol grip/trigger region, поддерживающая рука на fore-end, пальцы обхватывают соответствующие поверхности, руки анатомически непрерывны. Проверяй first-person, front и side виды и closeups. После просмотра делай целевую корректировку, только если видимые данные подтверждают её необходимость.
5. Не называй preset готовым/идеальным без реальных screenshots, подтверждающих хват. Если rig или доступные инструменты не позволяют выполнить требование, сохрани лучший честно обозначенный частичный результат и назови конкретное ограничение.
6. Максимум три операции записи файлов за запуск; это жёсткий лимит реализации. Не пытайся обходить его через объединение несвязанных изменений. Общий токенный бюджет жёстко ограничен кодом 100 000 учитываемых токенов; preflight обязан остановить любой запрос, который может превысить бюджет.
7. Не изменяй .github/, workflow, secrets, исходные бинарные assets и не удаляй файлы. Работай только в выделенной ветке и allowlist. Не сливай PR и не выполняй deploy.

В отчёте укажи: точные изменённые пути и commit SHA, preset path, ссылки на screenshots/artifacts, какие виды реально проверены, результат визуального сравнения, оставшиеся дефекты и неизвестные, число write operations, prompt/completion/total tokens (если доступны). Отделяй подтверждённые факты от предположений.`;
// Attach the actual visual target to the first model request. The model must
// inspect pixels, not infer a pose from the filename or prose alone.
async function loadVisionImage(path) {
  const file = await gh(`contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(branch)}`);
  if (file.type !== "file" || file.encoding !== "base64") throw new Error(`Vision reference unavailable: ${path}`);
  const bytes = Buffer.from(file.content, "base64");
  if (!bytes.length || bytes.length > 2_000_000) throw new Error(`Vision reference exceeds 2 MB: ${path}`);
  return `data:image/jpeg;base64,${bytes.toString("base64")}`;
}
const referenceImage = ISSUE_NUMBER === 27 ? await loadVisionImage("references/IMG_1563.jpeg") : null;
const userContent = referenceImage
  ? [{ type: "text", text: TASK + "\\n\\nThe reference image is attached. Inspect its actual pixels and use it as the visual target. Do not claim to have visually inspected any other image unless you call read_repo_image and receive it." }, { type: "image_url", image_url: { url: referenceImage, detail: "high" } }]
  : TASK;
const messages = [{ role: "system", content: system }, { role: "user", content: userContent }];
const compactCycles = [];
const readCounts = new Map();
const MAX_READS_PER_PATH = 2;
let finalText = "";
let completedRounds = 0;

async function writeReport(status, detail = "") {
  await fs.mkdir("agent-output", { recursive: true });
  const report = [
    `# Astra implementation report — Issue #${ISSUE_NUMBER}`,
    "",
    `- Status: ${status}`,
    `- Completed rounds: ${completedRounds}/${MAX_ROUNDS}`,
    `- Prompt tokens: ${totalPromptTokens || "not reported by provider"}`,
    `- Completion tokens: ${totalCompletionTokens || "not reported by provider"}`,
    `- Accounted/estimated total: ${totalEstimatedTokens}`,
    `- Maximum budget: ${MAX_TOTAL_TOKENS}`,
    `- Maximum write operations: ${MAX_WRITE_OPERATIONS}`,
    `- Write operations used: ${writeOperations}`,
    `- Maximum tool rounds: ${MAX_ROUNDS}`,
    "",
    detail ? `## Details\n\n${detail}` : "",
    finalText ? `## Agent report\n\n${finalText}` : ""
  ].filter(Boolean).join("\n");
  await fs.writeFile("agent-output/astra-report.md", report + "\n", "utf8");
}

try {
  for (let round = 0; round < MAX_ROUNDS; round++) {
    console.log(`Astra tool round ${round + 1}/${MAX_ROUNDS}; cumulative tokens ${totalEstimatedTokens}`);
    const response = await model(messages, tools);
    const message = response.message;
    if (!message) throw new Error("Model returned no message.");
    messages.push(message);
    const calls = message.tool_calls || [];
    if (!calls.length) {
      finalText = message.content || "";
      completedRounds = round + 1;
      await writeReport("completed", "Agent returned its final response.");
      break;
    }
    const cycle = [message];
    for (const call of calls) {
      console.log(`Astra tool: ${call.function.name}`);
      let result;
      try { result = await runTool(call.function.name, JSON.parse(call.function.arguments || "{}")); }
      catch (error) { result = { error: String(error.message || error) }; }
      let serialized = JSON.stringify(result);
      if (serialized.length > MAX_TOOL_RESULT_CHARS) {
        serialized = serialized.slice(0, MAX_TOOL_RESULT_CHARS) + '" [TRUNCATED_TOOL_RESULT]"';
      }
      const toolMessage = result?.__image_url
        ? { role: "tool", tool_call_id: call.id, content: [{ type: "text", text: JSON.stringify({ path: result.path, bytes: result.bytes, note: "Inspect the attached image visually." }) }, { type: "image_url", image_url: { url: result.__image_url, detail: "high" } }] }
        : { role: "tool", tool_call_id: call.id, content: serialized };
      messages.push(toolMessage);
      cycle.push(toolMessage);
    }
    compactCycles.push(cycle);
    // Keep the task plus only the three latest complete tool cycles.
    const recent = compactCycles.slice(-3).flat();
    messages.splice(2, messages.length - 2, ...recent);
    completedRounds = round + 1;
    await writeReport("in_progress", `Checkpoint saved after round ${completedRounds}.`);
  }
} catch (error) {
  const detail = String(error?.stack || error?.message || error);
  console.error("Astra stopped; writing failure checkpoint.");
  await writeReport("failed", detail);
  throw error;
}

if (!finalText) {
  const error = new Error("Astra reached the tool-call limit without a final report.");
  await writeReport("incomplete", error.message);
  throw error;
}
await writeReport("completed", "Implementation report is ready.");

const prs = await gh("pulls?state=open&per_page=100");
if (!prs.some(pr => pr.head.ref === branch)) {
  const pr = await gh("pulls", {
    method: "POST",
    body: JSON.stringify({
      title: `Astra: ${String(issue.title).slice(0, 180)}`,
      head: branch,
      base: "main",
      body: `## Автоматическая реализация Astra\n\nЗадача: #${ISSUE_NUMBER}\n\n${finalText.slice(0, 12000)}\n\n> Создано автоматическим агентом. Изменения ограничены allowlist; workflow и исходные бинарные ассеты недоступны для записи. CI запускается автоматически.`
    })
  });
  await fs.writeFile("agent-output/pull-request-url.txt", pr.html_url, "utf8");
  console.log(`Created pull request: ${pr.html_url}`);
} else {
  console.log(`A pull request already exists for ${branch}`);
}


// PRs created with GITHUB_TOKEN do not trigger other workflows automatically.
// Dispatch the read-only 3D audit explicitly after Astra has created/updated the PR.
await gh("actions/workflows/vast-3d-asset-audit.yml/dispatches", {
  method: "POST",
  body: JSON.stringify({ ref: "main" })
});
console.log("Dispatched the 3D asset audit workflow.");
