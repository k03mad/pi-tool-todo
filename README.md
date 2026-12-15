[pi-cmd-btw](https://github.com/k03mad/pi-cmd-btw) · [pi-cmd-context](https://github.com/k03mad/pi-cmd-context) · [pi-tool-background](https://github.com/k03mad/pi-tool-background) · [pi-tool-recall](https://github.com/k03mad/pi-tool-recall) · **`pi-tool-todo`** · [pi-ui-edit](https://github.com/k03mad/pi-ui-edit)

# Pi Tool Todo

A live task plan for [Pi](https://pi.dev) that shows what the agent has finished, what it’s working on and what’s next.

![Pi’s task plan with “Implement the password reset endpoint” highlighted as the current step](./screenshot.png)

## Install

```bash
pi install npm:@k03mad/pi-tool-todo
```

## Features

- Pi creates and updates the plan automatically for multi-step tasks.
- A compact panel keeps the current step and nearby steps visible at the top of the terminal.
- Expand any `todo` result to see the full plan at that point in the conversation.
- Pi restores the plan when you resume a session or switch branches and retains it through context compaction.
