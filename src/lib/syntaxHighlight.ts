export type TokenKind =
  | "plain"
  | "comment"
  | "prompt"
  | "keyword"
  | "command"
  | "string"
  | "number"
  | "ip"
  | "flag"
  | "path"
  | "param"
  | "tag"
  | "attr"
  | "variable"
  | "cliPlain"
  | "cliComment"
  | "ciscoPrompt"
  | "linuxRootPrompt"
  | "linuxUserPrompt"
  | "mikrotikPath"
  | "mikrotikProp"
  | "mikrotikStr";

export interface SyntaxToken {
  kind: TokenKind;
  text: string;
}

export const TOKEN_COLOR_CLASS: Record<TokenKind, string> = {
  plain: "text-[#f1ede4]",
  comment: "italic text-[#8c8578]",
  prompt: "font-semibold text-[#67e8f9]",
  keyword: "font-medium text-[#c4b5fd]",
  command: "font-medium text-[#7dd3fc]",
  string: "text-[#86efac]",
  number: "text-[#fdba74]",
  ip: "font-medium text-[#f9a8d4]",
  flag: "text-[#fcd34d]",
  path: "text-[#a5f3fc]",
  param: "text-[#fde047]",
  tag: "text-[#fca5a5]",
  attr: "text-[#fcd34d]",
  variable: "text-[#fda4af]",
  cliPlain: "text-neutral-100",
  cliComment: "italic text-neutral-500",
  ciscoPrompt: "font-semibold text-sky-400",
  linuxRootPrompt: "font-semibold text-rose-400",
  linuxUserPrompt: "font-semibold text-emerald-400",
  mikrotikPath: "text-cyan-400",
  mikrotikProp: "text-emerald-400",
  mikrotikStr: "text-neutral-200",
};

interface Rule {
  kind: TokenKind;
  pattern: RegExp;
}

function scanWithRules(line: string, rules: Rule[]): SyntaxToken[] {
  if (!line) return [];
  const tokens: SyntaxToken[] = [];
  let idx = 0;

  while (idx < line.length) {
    let matched = false;
    const slice = line.slice(idx);

    for (const rule of rules) {
      const m = rule.pattern.exec(slice);
      if (m && m.index === 0 && m[0].length > 0) {
        tokens.push({ kind: rule.kind, text: m[0] });
        idx += m[0].length;
        matched = true;
        break;
      }
    }

    if (!matched) {
      const last = tokens[tokens.length - 1];
      const ch = line[idx]!;
      if (last && last.kind === "plain") {
        last.text += ch;
      } else {
        tokens.push({ kind: "plain", text: ch });
      }
      idx += 1;
    }
  }

  return tokens;
}

const LINUX_COMMANDS = new Set([
  "sudo",
  "apt",
  "apt-get",
  "dpkg",
  "dnf",
  "yum",
  "pacman",
  "systemctl",
  "service",
  "journalctl",
  "chmod",
  "chown",
  "grep",
  "egrep",
  "awk",
  "sed",
  "cat",
  "less",
  "more",
  "head",
  "tail",
  "nano",
  "vim",
  "vi",
  "ls",
  "ll",
  "cd",
  "pwd",
  "mkdir",
  "rmdir",
  "rm",
  "cp",
  "mv",
  "ln",
  "touch",
  "echo",
  "printf",
  "ip",
  "ifconfig",
  "ping",
  "curl",
  "wget",
  "ssh",
  "scp",
  "rsync",
  "ufw",
  "iptables",
  "nft",
  "netplan",
  "nmcli",
  "ss",
  "netstat",
  "dig",
  "nslookup",
  "traceroute",
  "tcpdump",
  "docker",
  "git",
  "tar",
  "gzip",
  "zip",
  "unzip",
  "ps",
  "top",
  "htop",
  "kill",
  "pkill",
  "df",
  "du",
  "free",
  "find",
  "xargs",
  "man",
  "export",
  "source",
  "passwd",
  "useradd",
  "usermod",
  "adduser",
  "su",
  "whoami",
  "uname",
  "hostname",
  "hostnamectl",
  "nginx",
  "apache2",
  "certbot",
  "crontab",
  "tee",
  "sort",
  "uniq",
  "wc",
  "cut",
  "tr",
  "env",
  "alias",
  "which",
  "mount",
  "umount",
  "lsblk",
  "fdisk",
]);

const LANG_KEYWORDS: Record<string, Set<string>> = {
  python: new Set([
    "def",
    "class",
    "return",
    "import",
    "from",
    "as",
    "if",
    "elif",
    "else",
    "for",
    "while",
    "in",
    "not",
    "and",
    "or",
    "is",
    "None",
    "True",
    "False",
    "try",
    "except",
    "finally",
    "with",
    "yield",
    "lambda",
    "pass",
    "break",
    "continue",
    "async",
    "await",
    "raise",
    "print",
    "len",
    "range",
  ]),
  javascript: new Set([
    "const",
    "let",
    "var",
    "function",
    "return",
    "if",
    "else",
    "for",
    "while",
    "do",
    "switch",
    "case",
    "default",
    "break",
    "continue",
    "import",
    "export",
    "from",
    "async",
    "await",
    "try",
    "catch",
    "finally",
    "throw",
    "new",
    "class",
    "extends",
    "this",
    "super",
    "typeof",
    "instanceof",
    "true",
    "false",
    "null",
    "undefined",
  ]),
  typescript: new Set([
    "const",
    "let",
    "var",
    "function",
    "return",
    "if",
    "else",
    "for",
    "while",
    "switch",
    "case",
    "default",
    "break",
    "continue",
    "import",
    "export",
    "from",
    "async",
    "await",
    "try",
    "catch",
    "finally",
    "throw",
    "new",
    "class",
    "extends",
    "implements",
    "interface",
    "type",
    "enum",
    "readonly",
    "public",
    "private",
    "protected",
    "as",
    "satisfies",
    "keyof",
    "typeof",
    "true",
    "false",
    "null",
    "undefined",
    "string",
    "number",
    "boolean",
    "void",
  ]),
  sql: new Set([
    "SELECT",
    "FROM",
    "WHERE",
    "INSERT",
    "INTO",
    "VALUES",
    "UPDATE",
    "SET",
    "DELETE",
    "CREATE",
    "TABLE",
    "ALTER",
    "DROP",
    "INDEX",
    "VIEW",
    "JOIN",
    "INNER",
    "LEFT",
    "RIGHT",
    "FULL",
    "ON",
    "GROUP",
    "BY",
    "ORDER",
    "ASC",
    "DESC",
    "HAVING",
    "LIMIT",
    "OFFSET",
    "AS",
    "AND",
    "OR",
    "NOT",
    "IN",
    "IS",
    "NULL",
    "PRIMARY",
    "KEY",
    "FOREIGN",
    "REFERENCES",
    "DISTINCT",
    "COUNT",
    "SUM",
    "AVG",
    "MIN",
    "MAX",
  ]),
  php: new Set([
    "php",
    "echo",
    "print",
    "function",
    "return",
    "if",
    "elseif",
    "else",
    "for",
    "foreach",
    "while",
    "as",
    "class",
    "public",
    "private",
    "protected",
    "static",
    "new",
    "try",
    "catch",
    "throw",
    "namespace",
    "use",
    "require",
    "include",
    "true",
    "false",
    "null",
    "array",
  ]),
  cpp: new Set([
    "include",
    "define",
    "using",
    "namespace",
    "std",
    "int",
    "long",
    "double",
    "float",
    "char",
    "bool",
    "void",
    "auto",
    "const",
    "static",
    "struct",
    "class",
    "public",
    "private",
    "protected",
    "return",
    "if",
    "else",
    "for",
    "while",
    "switch",
    "case",
    "break",
    "continue",
    "new",
    "delete",
    "nullptr",
    "true",
    "false",
    "cout",
    "cin",
    "endl",
    "string",
    "vector",
  ]),
  java: new Set([
    "public",
    "private",
    "protected",
    "class",
    "interface",
    "extends",
    "implements",
    "static",
    "final",
    "void",
    "int",
    "long",
    "double",
    "float",
    "boolean",
    "char",
    "String",
    "return",
    "if",
    "else",
    "for",
    "while",
    "switch",
    "case",
    "break",
    "continue",
    "new",
    "this",
    "super",
    "try",
    "catch",
    "finally",
    "throw",
    "throws",
    "import",
    "package",
    "true",
    "false",
    "null",
  ]),
};

function tokenizeCiscoLine(line: string): SyntaxToken[] {
  const trimmed = line.trimStart();
  if (trimmed.startsWith("!") || trimmed.startsWith("#")) {
    return [{ kind: "cliComment", text: line }];
  }

  const tokens: SyntaxToken[] = [];
  let rest = line;

  const promptMatch = /^(\s*[A-Za-z0-9._-]+(?:\([a-zA-Z0-9_-]+\))?[>#])/.exec(rest);
  if (promptMatch) {
    tokens.push({ kind: "ciscoPrompt", text: promptMatch[1]! });
    rest = rest.slice(promptMatch[1]!.length);
  }

  if (rest) {
    tokens.push({ kind: "cliPlain", text: rest });
  }

  return tokens;
}

function tokenizeLinuxLine(line: string): SyntaxToken[] {
  const tokens: SyntaxToken[] = [];
  let rest = line;

  // 1. Named root prompt (root#, root@host:~#, user@host:/path#)
  const rootNamedMatch =
    /^(\s*(?:root#|[a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+:[^#\n]*#))(?=\s|$)/.exec(rest);
  if (rootNamedMatch) {
    tokens.push({ kind: "linuxRootPrompt", text: rootNamedMatch[1]! });
    rest = rest.slice(rootNamedMatch[1]!.length);
  } else {
    // 2. User prompt (user$, username@host:~$, or bare $)
    const userPromptMatch =
      /^(\s*(?:[a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+:[^$\n]*\$|[a-zA-Z0-9._-]+\$|\$))(?=\s|$)/.exec(
        rest
      );
    if (userPromptMatch) {
      tokens.push({ kind: "linuxUserPrompt", text: userPromptMatch[1]! });
      rest = rest.slice(userPromptMatch[1]!.length);
    } else if (rest.trimStart().startsWith("#")) {
      // 3. Bare "# <command>" root prompt vs pure "# comment" line
      const bareRootMatch = /^(\s*#)(\s+)([a-zA-Z0-9._/-]+)(?=\s|$)/.exec(rest);
      const firstCmd = bareRootMatch?.[3]?.split("/").pop() ?? "";
      if (bareRootMatch && LINUX_COMMANDS.has(firstCmd)) {
        tokens.push({ kind: "linuxRootPrompt", text: bareRootMatch[1]! });
        rest = rest.slice(bareRootMatch[1]!.length);
      } else {
        return [{ kind: "cliComment", text: line }];
      }
    }
  }

  if (rest) {
    const commentIdx = rest.search(/(?:^|\s)#/);
    if (commentIdx >= 0) {
      const hashPos = rest.indexOf("#", commentIdx);
      if (hashPos > 0) {
        tokens.push({ kind: "cliPlain", text: rest.slice(0, hashPos) });
      }
      tokens.push({ kind: "cliComment", text: rest.slice(hashPos) });
    } else {
      tokens.push({ kind: "cliPlain", text: rest });
    }
  }

  return tokens;
}

function tokenizeMikrotikLine(line: string): SyntaxToken[] {
  if (line.trimStart().startsWith("#")) {
    return [{ kind: "cliComment", text: line }];
  }

  const tokens: SyntaxToken[] = [];
  let rest = line;

  const promptMatch = /^(\s*\[[^\]\n]+\](?:\s+\/[a-zA-Z0-9/_ -]+)?\s*>)/.exec(rest);
  if (promptMatch) {
    tokens.push({ kind: "cliPlain", text: promptMatch[1]! });
    rest = rest.slice(promptMatch[1]!.length);
  }

  let idx = 0;
  const pushPlain = (text: string) => {
    if (!text) return;
    const last = tokens[tokens.length - 1];
    if (last && last.kind === "cliPlain") {
      last.text += text;
    } else {
      tokens.push({ kind: "cliPlain", text });
    }
  };

  while (idx < rest.length) {
    const slice = rest.slice(idx);
    const prevChar = idx === 0 ? "" : rest[idx - 1]!;
    const atBoundary = idx === 0 || /\s/.test(prevChar);

    if (atBoundary && slice.startsWith("#")) {
      tokens.push({ kind: "cliComment", text: slice });
      break;
    }

    if (slice.startsWith('"')) {
      const strMatch = /^"(?:[^"\\]|\\.)*"/.exec(slice);
      if (strMatch) {
        tokens.push({ kind: "mikrotikStr", text: strMatch[0] });
        idx += strMatch[0].length;
        continue;
      }
    }

    if (atBoundary && slice.startsWith("/")) {
      const pathMatch = /^\/[a-zA-Z][a-zA-Z0-9-]*(?:\/[a-zA-Z0-9-]+)*/.exec(slice);
      if (pathMatch) {
        tokens.push({ kind: "mikrotikPath", text: pathMatch[0] });
        idx += pathMatch[0].length;
        continue;
      }
    }

    if (atBoundary) {
      const propMatch = /^[a-zA-Z][a-zA-Z0-9-]*=/.exec(slice);
      if (propMatch) {
        tokens.push({ kind: "mikrotikProp", text: propMatch[0] });
        idx += propMatch[0].length;
        continue;
      }
    }

    pushPlain(rest[idx]!);
    idx += 1;
  }

  return tokens;
}

function tokenizeHtmlLine(line: string): SyntaxToken[] {
  return scanWithRules(line, [
    { kind: "comment", pattern: /^<!--[\s\S]*?-->/ },
    { kind: "string", pattern: /^"(?:[^"\\]|\\.)*"/ },
    { kind: "string", pattern: /^'[^']*'/ },
    { kind: "tag", pattern: /^<\/?[a-zA-Z][a-zA-Z0-9-]*/ },
    { kind: "tag", pattern: /^\/?>/ },
    { kind: "attr", pattern: /^[a-zA-Z_:][a-zA-Z0-9_.:-]*(?==)/ },
  ]);
}

function tokenizeCssLine(line: string): SyntaxToken[] {
  return scanWithRules(line, [
    { kind: "comment", pattern: /^\/\*[\s\S]*?\*\// },
    { kind: "string", pattern: /^"(?:[^"\\]|\\.)*"/ },
    { kind: "string", pattern: /^'[^']*'/ },
    { kind: "keyword", pattern: /^@[a-zA-Z-]+/ },
    { kind: "attr", pattern: /^[a-zA-Z-]+(?=\s*:)/ },
    { kind: "number", pattern: /^#[0-9a-fA-F]{3,8}\b/ },
    { kind: "number", pattern: /^\b\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw|s|ms|deg)?\b/ },
    { kind: "tag", pattern: /^[.#][a-zA-Z_][a-zA-Z0-9_-]*/ },
  ]);
}

function tokenizeJsonLine(line: string): SyntaxToken[] {
  return scanWithRules(line, [
    { kind: "attr", pattern: /^"(?:[^"\\]|\\.)*"(?=\s*:)/ },
    { kind: "string", pattern: /^"(?:[^"\\]|\\.)*"/ },
    { kind: "keyword", pattern: /^\b(?:true|false|null)\b/ },
    { kind: "number", pattern: /^-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/ },
  ]);
}

function tokenizeYamlLine(line: string): SyntaxToken[] {
  if (line.trimStart().startsWith("#")) {
    return [{ kind: "comment", text: line }];
  }
  return scanWithRules(line, [
    { kind: "comment", pattern: /^#.*$/ },
    { kind: "string", pattern: /^"(?:[^"\\]|\\.)*"/ },
    { kind: "string", pattern: /^'[^']*'/ },
    { kind: "attr", pattern: /^[a-zA-Z0-9_.-]+(?=\s*:)/ },
    { kind: "keyword", pattern: /^\b(?:true|false|null|yes|no)\b/i },
    { kind: "number", pattern: /^\b\d+(?:\.\d+)?\b/ },
  ]);
}

function tokenizeProgrammingLine(line: string, lang: string): SyntaxToken[] {
  const kw = LANG_KEYWORDS[lang];
  const isSql = lang === "sql";
  const isPy = lang === "python";
  const isPhp = lang === "php";
  const isCpp = lang === "cpp";

  const rules: Rule[] = [];
  if (isPy) {
    rules.push({ kind: "comment", pattern: /^#.*$/ });
  } else if (isSql) {
    rules.push({ kind: "comment", pattern: /^--.*$/ });
  } else {
    rules.push({ kind: "comment", pattern: /^\/\/.*$/ });
    rules.push({ kind: "comment", pattern: /^\/\*[\s\S]*?\*\// });
    if (isPhp) rules.push({ kind: "comment", pattern: /^#.*$/ });
  }

  if (isCpp) {
    rules.push({ kind: "keyword", pattern: /^#[a-zA-Z]+/ });
  }
  if (isPhp) {
    rules.push({ kind: "tag", pattern: /^<\?php|\?>/ });
    rules.push({ kind: "variable", pattern: /^\$[a-zA-Z_][a-zA-Z0-9_]*/ });
  }

  rules.push(
    { kind: "string", pattern: /^"(?:[^"\\]|\\.)*"/ },
    { kind: "string", pattern: /^'(?:[^'\\]|\\.)*'/ },
    { kind: "string", pattern: /^`(?:[^`\\]|\\.)*`/ },
    { kind: "number", pattern: /^\b(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?)\b/ },
    { kind: "plain", pattern: /^[a-zA-Z_][a-zA-Z0-9_]*/ }
  );

  const body = scanWithRules(line, rules);
  if (!kw) return body;

  return body.map((tok) => {
    if (tok.kind === "plain") {
      const lookup = isSql ? tok.text.toUpperCase() : tok.text;
      if (kw.has(lookup)) {
        return { kind: "keyword", text: tok.text };
      }
    }
    return tok;
  });
}

function tokenizeOutputLine(line: string): SyntaxToken[] {
  return scanWithRules(line, [
    { kind: "ip", pattern: /^\b\d{1,3}(?:\.\d{1,3}){3}(?:\/\d{1,2})?\b/ },
    { kind: "ip", pattern: /^(?:[0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}(?:\/\d{1,3})?/ },
    {
      kind: "string",
      pattern:
        /^(?:\b(?:up|ok|success|alive|connected|established|reachable|reply from)\b|0%\s*(?:packet\s+)?loss)/i,
    },
    {
      kind: "tag",
      pattern:
        /^(?:\b(?:administratively\s+down|down|fail|failed|error|unreachable|timeout)\b|request\s+timed\s+out|100%\s*(?:packet\s+)?loss)/i,
    },
    {
      kind: "param",
      pattern: /^(?:time|ttl|icmp_seq|bytes|seq|rtt|min|avg|max)=/i,
    },
    {
      kind: "command",
      pattern:
        /^\b(?:Interface|IP-Address|OK\?|Method|Status|Protocol|PING|Pinging|Tracing|traceroute|Packets|Sent|Received|Lost|Approximate)\b/,
    },
    { kind: "number", pattern: /^\b\d+(?:\.\d+)?(?:\s*(?:ms|%|bytes|kbps|mbps))?\b/i },
  ]);
}

export function highlightCodeLine(line: string, rawLanguage: string): SyntaxToken[] {
  const lang = rawLanguage.trim().toLowerCase();
  if (!line) return [];
  if (lang === "cisco") return tokenizeCiscoLine(line);
  if (lang === "linux" || lang === "bash" || lang === "sh") return tokenizeLinuxLine(line);
  if (lang === "mikrotik" || lang === "routeros") return tokenizeMikrotikLine(line);
  if (lang === "output") return tokenizeOutputLine(line);
  if (lang === "html") return tokenizeHtmlLine(line);
  if (lang === "css") return tokenizeCssLine(line);
  if (lang === "json") return tokenizeJsonLine(line);
  if (lang === "yaml" || lang === "yml") return tokenizeYamlLine(line);
  if (LANG_KEYWORDS[lang]) return tokenizeProgrammingLine(line, lang);
  return [{ kind: "plain", text: line }];
}
