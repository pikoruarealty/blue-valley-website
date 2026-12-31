// Blocks changes the weekly SEO agent is not allowed to make (docs/SEO_AGENT.md).
//   node scripts/seo-guard.mjs        run from the repository root
//
// Compares the working tree with HEAD. Fails when a file outside the permitted area was
// touched, when a fact, a table, a web address or a protected part of the home page was
// changed, when too much changed at once, or when the site would gain a price, a RERA number,
// a possession date, a phone number, an outside link or code that it does not have yet.
// Writes .seo-run/review-notes.md: new figures, claims and links the reviewer has to look at.
// Tests: node scripts/test-seo-guard.mjs

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Text a person or the agent writes. */
const SOURCE = /^(?:docs\/seo-log\.md|index\.html|pages\/llms\.txt|pages\/(?:guides\/)?[a-z0-9]+(?:-[a-z0-9]+)*\.html)$/;
/** Made from it by scripts/build.mjs; seo-verify checks that they match their source. */
const MADE = /^(?:sitemap\.xml|llms\.txt|(?:guides\/)?(?!404\.html|privacy\.html|google)[a-z0-9]+(?:-[a-z0-9]+)*\.html)$/;
const MAX_FILES = 40; // half of them are made by the build
const MAX_ADDED = 40_000; // characters of source text; a long guide is about 6,000

/** What the agent may change on the home page. Everything else there belongs to a person. */
const openParts = (html) =>
  html
    .replace(/<!--seo-->[\s\S]*?<!--\/seo-->/, "")
    .replace(/<!--map-->[\s\S]*?<!--\/map-->/, "")
    .replace(/<title>[\s\S]*?<\/title>/, "")
    .replace(/<meta name="(?:description|updated)" content="[^"]*">/g, "")
    .replace(/<p class="guidelinks">[\s\S]*?<\/p>/g, "")
    .replace(/(<section class="faq"[\s\S]*?<div>[\s\S]*?<\/div>\s*<div>)[\s\S]*?(<\/section>)/, "$1$2");
const RERA_ANSWER = /<details><summary>Is the project RERA registered\?<\/summary>[\s\S]*?<\/details>/;
/** Tables, fact lists and price placeholders on inner pages: compared one by one. */
const facts = (html) => [...html.matchAll(/<table>[\s\S]*?<\/table>|<dl class="ledger">[\s\S]*?<\/dl>|\{\{[\w-]+\}\}/g)].map(([part]) => part);

const OFFICIAL = /(?:^|\.)(?:gov\.in|nic\.in|rbi\.org\.in|goyalco\.com|goyalbluevalley\.com)$/;
const host = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\.|\.$/g, "");
  } catch {
    return url;
  }
};
const digits = (text) => text.replace(/\D/g, "").slice(-10);
const plain = (text) => text.toLowerCase().replace(/[\s,]+/g, "");
/** [what it is, how it looks, how two of them are compared]. Text that is already on the site passes. */
const BLOCKED = [
  ["a price", /(?:₹|\bRs\.?|\bINR)\s?\d[\d,]*(?:\.\d+)?(?:\s*(?:crores?|cr|lakhs?|lacs?)\b)?|\b\d[\d,]*(?:\.\d+)?\s*(?:crores?|cr|lakhs?|lacs?)\b/gi, plain],
  ["a RERA number", /\b(?:PR|MAA|CAA|RAA|AG)\s?\/\s?GJ\s?\/[^\s"'`<]*|\bA\d{11}\b/gi, plain],
  ["a possession date", /\b(?:possession|handover|completion|ready)\b[^."'`\n<]{0,40}\b20\d\d\b/gi, plain],
  ["a phone number", /(?:\+?91[\s\u00a0-]?|\b0)?\b[6-9]\d{4}[\s\u00a0-]?\d{5}\b/g, digits],
  ["an email address", /[\w.+-]+@[\w-]+\.[a-z][\w.-]*/gi, plain],
  ["a link to a website that is not official", /https?:\/\/[^\s"'`)<>\]]+/g, host, (url) => OFFICIAL.test(host(url))],
  ["code that loads or runs something", /<(?:iframe|script|object|embed|form|style|link|base|meta http-equiv)\b|\bjavascript:|\son[a-z]+\s*=\s*["']/gi, plain],
  ["hidden text", /\bstyle\s*=|\shidden\b(?=[\s>=])|class="[^"]*\bsr\b[^"]*"/gi, plain],
];
const NOTES = [
  ["figure", /\d+(?:[.,]\d+)*\s*(?:%|per ?cent|km|kilomet\w+|minutes?|mins?|acres?|plots?|months?|years?|sq\.?\s*(?:ft|feet|m|yd|yards?)|lakh|crore|ft|metres?)\b/gi],
  ["claim", /\b(?:guarantee\w*|assured|appreciat\w+|yield|returns?|tax[- ]free|exempt\w*|best|largest|biggest|first|only|award\w*|approved|clear title|official)\b/gi],
  ["link", /https?:\/\/[^\s"'`)<>\]]+/g],
];

/** Text that counts as "already on the site". The budgets in the popup are choices, not prices. */
export const isSiteText = (file) => file === "index.html" || /^pages\/.*\.(?:html|txt)$/.test(file) || MADE.test(file);

/** New lines of the home page without the two parts the build writes. */
const ownLines = (before, after) => {
  const own = (html) => html.replace(/<!--seo-->[\s\S]*?<!--\/seo-->/, "").replace(/<!--map-->[\s\S]*?<!--\/map-->/, "").split("\n");
  const old = new Set(own(before));
  return own(after).filter((line) => !old.has(line));
};
/** Never fine in a new line, even though the site has it elsewhere. */
const NEVER = new Set(["code that loads or runs something", "hidden text"]);

/** before and after: file -> whole text (no entry when the file does not exist). added: file -> added lines. */
export function guard({ before, after, added, siteText }) {
  const problems = [];
  const notes = [];
  const files = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  for (const file of files) {
    if (!SOURCE.test(file) && !MADE.test(file)) problems.push(`not allowed to change: ${file}`);
    else if (after[file] === undefined) problems.push(`not allowed to delete: ${file}`);
  }
  const [oldHome, newHome] = [before["index.html"], after["index.html"]];
  if (oldHome !== undefined && newHome !== undefined) {
    if (openParts(oldHome) !== openParts(newHome)) problems.push("only a person may change this in index.html: everything except the title, description, date, questions and links to pages");
    if (oldHome.match(RERA_ANSWER)?.[0] !== newHome.match(RERA_ANSWER)?.[0]) problems.push("only a person may change this in index.html: the RERA answer");
  }
  for (const file of files.filter((name) => name.startsWith("pages/") && name.endsWith(".html") && before[name] !== undefined && after[name] !== undefined)) {
    const now = facts(after[file]);
    for (const part of facts(before[file])) {
      const at = now.indexOf(part);
      if (at < 0) problems.push(`only a person may change this in ${file}: ${part.startsWith("{{") ? part : "a table or a list of facts"}`);
      else now.splice(at, 1);
    }
  }
  if (files.length > MAX_FILES) problems.push(`too many files changed at once (more than ${MAX_FILES})`);
  const known = new Map(BLOCKED.map(([label, pattern, same]) => [label, new Set([...siteText.matchAll(pattern)].map(([text]) => same(text)))]));
  const knownText = plain(siteText);
  let length = 0;
  for (const [file, lines] of Object.entries(added)) {
    // Pages made by the build repeat their source, and the build adds scripts and styles to them.
    if (file === "docs/seo-log.md" || !SOURCE.test(file)) continue;
    for (const line of file === "index.html" ? ownLines(before[file] ?? "", after[file]) : lines) {
      length += line.length;
      for (const [label, pattern, same, fine] of BLOCKED)
        for (const [text] of line.matchAll(pattern))
          if (NEVER.has(label) || (!known.get(label).has(same(text)) && !fine?.(text))) problems.push(`${file} would add ${label}: "${text.trim().slice(0, 80)}"`);
      for (const [label, pattern] of NOTES)
        for (const match of line.matchAll(pattern)) {
          const around = line.slice(Math.max(0, match.index - 80), match.index + 120).trim();
          if (!knownText.includes(plain(label === "claim" ? around : match[0]))) notes.push(`${label} "${match[0].trim()}" in ${file}: ${around}`);
        }
    }
  }
  if (length > MAX_ADDED) problems.push(`too much text changed at once (more than ${MAX_ADDED} characters)`);
  return { problems: [...new Set(problems)], notes: [...new Set(notes)] };
}

function main() {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const list = (...args) => git(...args).split("\0").filter(Boolean);
  const untracked = list("ls-files", "-z", "--others", "--exclude-standard");
  const tracked = list("diff", "-z", "--no-renames", "--name-only", "HEAD");
  const inHead = new Set(list("ls-tree", "-r", "-z", "--name-only", "HEAD"));
  const before = {};
  const after = {};
  const added = {};
  for (const file of new Set([...tracked, ...untracked])) {
    const text = existsSync(file) ? readFileSync(file, "utf8") : undefined;
    if (inHead.has(file)) before[file] = git("show", `HEAD:${file}`);
    if (text === undefined) continue;
    after[file] = text;
    const old = new Set((before[file] ?? "").split("\n"));
    added[file] = text.split("\n").filter((line) => !old.has(line));
  }
  const siteText = [...inHead].filter(isSiteText).map((file) => git("show", `HEAD:${file}`)).join("\n");
  const { problems, notes } = guard({ before, after, added, siteText });
  if (existsSync(".seo-run") || notes.length) {
    mkdirSync(".seo-run", { recursive: true });
    writeFileSync(".seo-run/review-notes.md", notes.map((note) => `- ${note}\n`).join(""));
  }
  if (problems.length) {
    console.error(`[seo-guard] FAIL\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`[seo-guard] PASS: ${Object.keys(after).length} changed file(s), ${notes.length} thing(s) for the reviewer`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
