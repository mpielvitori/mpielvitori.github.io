#!/usr/bin/env python3
"""Hook PreToolUse: impide que Claude ejecute `git commit` o `git push`.

Lee el JSON del hook por stdin. Si el comando de shell invoca alguno de los dos,
responde con permissionDecision "deny"; si no, no imprime nada y deja pasar.
"""
import json
import os
import re
import shlex
import sys

BLOCKED = {"commit", "push"}
SHELLS = {"sh", "bash", "zsh"}
# Opciones globales de git que consumen el argumento siguiente.
OPTS_WITH_ARG = {"-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env"}
HEREDOC = re.compile(r"<<-?\s*(['\"]?)([A-Za-z_]\w*)\1")


def strip_heredocs(command):
    """Quita el cuerpo de los heredocs (es texto), salvo que alimenten a un shell."""
    kept, end, keep_body = [], None, False
    for line in command.split("\n"):
        if end is not None:
            if line.strip() == end:
                end = None
            elif keep_body:
                kept.append(line)
            continue
        kept.append(line)
        match = HEREDOC.search(line)
        if match:
            end = match.group(2)
            words = line[: match.start()].split()
            keep_body = any(os.path.basename(w) in SHELLS for w in words)
    return "\n".join(kept)


def tokenize(command):
    # Un salto de línea separa comandos, igual que ";".
    lexer = shlex.shlex(command.replace("\n", " ; "), posix=True, punctuation_chars=True)
    lexer.whitespace_split = True
    lexer.commenters = ""
    try:
        return list(lexer)
    except ValueError:  # comillas sin cerrar: mejor revisar de más
        return command.split()


def blocked_subcommand(command, depth=0):
    tokens = tokenize(strip_heredocs(command))
    for i, token in enumerate(tokens):
        word = token.lstrip("`$")
        # bash -c "git push"
        if depth < 3 and os.path.basename(word) in SHELLS:
            rest = tokens[i + 1 : i + 4]
            for j, arg in enumerate(rest[:-1]):
                if re.fullmatch(r"-[a-z]*c", arg):
                    found = blocked_subcommand(rest[j + 1], depth + 1)
                    if found:
                        return found
        if os.path.basename(word) != "git":
            continue
        j = i + 1
        while j < len(tokens) and tokens[j].startswith("-"):
            j += 2 if tokens[j] in OPTS_WITH_ARG else 1
        if j < len(tokens) and tokens[j].rstrip("`") in BLOCKED:
            return tokens[j].rstrip("`")
    return None


def main():
    command = json.load(sys.stdin).get("tool_input", {}).get("command") or ""
    found = blocked_subcommand(command)
    if not found:
        return
    print(json.dumps({
        "hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": "deny",
            "permissionDecisionReason": (
                f"Regla del proyecto: Claude no ejecuta `git {found}`. "
                "No lo intentes de otra forma. Sugerile al usuario un mensaje "
                "de commit en un bloque de código para que lo haga a mano."
            ),
        }
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
