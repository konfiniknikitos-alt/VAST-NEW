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
const MAX_ROUNDS = 12;
const MAX_TOTAL_TOKENS = 250_000;
const MAX_COMPLETION_TOKENS = 4_096;
const MAX_READ_CHARS = 24_000;
const MAX_TOOL_RESULT_CHARS = 12_000;
let totalPromptTokens = 0;
let totalCompletionTokens = 0;
let totalEstimatedTokens = 0;

async function model(messages, tools) {
  // Estimate the full next request before sending it. Reserve the maximum response
  // allowance so a single request cannot overshoot the run budget unnoticed.
  const estimatedPrompt = Math.ceil(JSON.stringify({ messages, tools }).length / 3);
  const projectedTotal = totalEstimatedTokens + estimatedPrompt + MAX_COMPLETION_TOKENS;
  if (projectedTotal > MAX_TOTAL_TOKENS) {
    throw new Error(`Preflight token budget stop: projected ${projectedTotal} > ${MAX_TOTAL_TOKENS}; request was not sent.`);
  }
  const response = await fetch(MODEL_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-6.3-astra",
      messages,
      tools,
      tool_choice: "auto",
      max_tokens: MAX_COMPLETION_TOKENS
    })
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(`TylerTokens HTTP ${response.status}: ${raw.slice(0, 1000)}`);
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
  { type: "function", function: { name: "read_repo_file", description: "Read a UTF-8 text file. Binary GLB/JPEG/MOV files cannot be read with this tool.", parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false } } },
  { type: "function", function: { name: "write_repo_file", description: "Create or update a UTF-8 text file on your isolated branch. Only viewer/, scripts/, docs/, assets/generated/ and package.json are writable. No deletes, workflow changes, secrets, or binary files. Preserve existing source assets.", parameters: { type: "object", properties: { path: { type: "string" }, content: { type: "string" }, message: { type: "string" } }, required: ["path", "content", "message"], additionalProperties: false } } }
];

async function runTool(name, args) {
  if (name === "list_repo_files") {
    const tree = await gh(`git/trees/${branch}?recursive=1`);
    if (tree.truncated) throw new Error("Repository tree response was truncated.");
    return tree.tree.filter(x => x.type === "blob" && x.path.startsWith(args.path_prefix || "")).slice(0, 160).map(x => ({ path: x.path, size: x.size ?? null }));
  }
  if (name === "read_repo_file") {
    const path = String(args.path || "");
    if (!path || path.startsWith("/") || path.includes("..")) throw new Error("Invalid path.");
    const file = await gh(`contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(branch)}`);
    if (file.type !== "file" || file.encoding !== "base64") throw new Error("Not a regular text file.");
    const bytes = Buffer.from(file.content, "base64");
    if (bytes.length > 150_000 || bytes.includes(0)) throw new Error("Binary or oversized file blocked.");
    const text = bytes.toString("utf8");
    return { path, content: text.length > MAX_READ_CHARS ? text.slice(0, MAX_READ_CHARS) + "\\n[TRUNCATED: read a narrower section]" : text, sha: file.sha };
  }
  if (name === "write_repo_file") {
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
    return { path, commit: result.commit?.sha, status: sha ? "updated" : "created" };
  }
  throw new Error(`Tool not allowed: ${name}`);
}

const system = `Ты — инженерный агент VAST-NEW. Выполни задачу из GitHub Issue. Ты можешь читать файлы и создавать/обновлять текстовые файлы только в allowlist. Работаешь в отдельной ветке, не в main. Запрещено менять .github/, workflow, секреты, исходные GLB/JPEG/MOV и удалять файлы. Не выдавай бинарные файлы за просмотренные. Перед правками изучи текущую структуру и существующий код, не дублируй функциональность. Сохраняй исходные модели. Реализуй конкретную задачу настолько полно, насколько возможно, добавь документацию/проверяемые тесты, если это уместно. Не выдумывай результаты тестов — CI выполнит их после PR. В конце дай краткий отчёт: изменения, важные решения, ограничения, как проверить.`;
const messages = [{ role: "system", content: system }, { role: "user", content: TASK }];
const compactCycles = [];
let finalText = "";
for (let round = 0; round < MAX_ROUNDS; round++) {
  console.log(`Astra tool round ${round + 1}/${MAX_ROUNDS}; cumulative tokens ${totalEstimatedTokens}`);
  const response = await model(messages, tools);
  const message = response.message;
  if (!message) throw new Error("Model returned no message.");
  messages.push(message);
  const calls = message.tool_calls || [];
  if (!calls.length) { finalText = message.content || ""; break; }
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
    const toolMessage = { role: "tool", tool_call_id: call.id, content: serialized };
    messages.push(toolMessage);
    cycle.push(toolMessage);
  }
  compactCycles.push(cycle);
  // Keep the task plus only the three latest complete tool cycles. This prevents
  // resending the full transcript on every round while preserving valid tool-call pairs.
  const recent = compactCycles.slice(-3).flat();
  messages.splice(2, messages.length - 2, ...recent);
}
if (!finalText) throw new Error("Astra reached the tool-call limit without a final report.");
await fs.mkdir("agent-output", { recursive: true });
await fs.writeFile("agent-output/astra-report.md", `# Astra implementation report — Issue #${ISSUE_NUMBER}\n\n${finalText}\n\n## Token usage\n- Prompt tokens: ${totalPromptTokens || "not reported by provider"}\n- Completion tokens: ${totalCompletionTokens || "not reported by provider"}\n- Accounted/estimated total: ${totalEstimatedTokens}\n- Maximum budget: ${MAX_TOTAL_TOKENS}\n- Maximum tool rounds: ${MAX_ROUNDS}\n`, "utf8");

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
