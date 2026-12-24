const COMMANDS = ['init', 'validate', 'print', 'diff', 'doctor', 'schema', 'completions', 'help'];

export function generateCompletions(shell: string): string {
  switch (shell) {
    case 'bash':
      return bashCompletions();
    case 'zsh':
      return zshCompletions();
    case 'fish':
      return fishCompletions();
    default:
      throw new Error(`Unsupported shell "${shell}". Use bash, zsh, or fish.`);
  }
}

function bashCompletions(): string {
  return `# bash completion for project-config
_project_config() {
  local cur="\${COMP_WORDS[COMP_CWORD]}"
  COMPREPLY=( $(compgen -W "${COMMANDS.join(' ')}" -- "$cur") )
}
complete -F _project_config project-config
`;
}

function zshCompletions(): string {
  return `#compdef project-config
_project_config() {
  local -a commands
  commands=(${COMMANDS.map((command) => `'${command}'`).join(' ')})
  _describe 'command' commands
}
compdef _project_config project-config
`;
}

function fishCompletions(): string {
  return COMMANDS.map((command) => `complete -c project-config -f -a ${command}`).join('\n') + '\n';
}
