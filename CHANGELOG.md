# Changelog

## [0.2.6]

### Changed

- The agent is now instructed to finish the plan directly when all work is complete, without first marking the last step as active.

## [0.2.5]

### Changed

- Collapsed `todo` results now show the title and current step on one line. Expand the result to read truncated steps in full.

## [0.2.4]

### Changed

- Updated development dependencies.

## [0.2.3]

### Changed

- `todo` calls now match Pi’s built-in tools, with a bold title, a blank line before the result and distinct colors for output and errors.

## [0.2.2]

### Changed

- Updated the README menu, package link and screenshot so they work on GitHub, npm and pi.dev.

## [0.2.1]

### Changed

- The task plan now appears as colored text above the chat without a background panel.

## [0.2.0]

### Changed

- **Breaking:** Use `todo({cancel: true})` instead of `todo({steps: []})` to discard a plan without marking its steps complete. Existing sessions still load normally.

### Fixed

- The panel now disappears when you finish a plan with `done: true` and stays hidden when you resume the session. The completed steps remain in the chat history.

## [0.1.11]

### Changed

- Listed `todo` in Pi’s tool catalog. The agent is now instructed to update the plan after each step, finish only when all steps are complete, and pause when it needs your input.

## [0.1.10]

### Changed

- Clarified that the plan should be finished before the final answer, and that questions for the user should be asked without tool calls or plan updates while waiting.
- The `todo` result now shows the current step and completion state.

## [0.1.9]

### Changed

- Updated development dependencies.

## [0.1.8]

### Changed

- The plan panel still restores on resume and branch changes, but Pi no longer sends hidden plan reminders after a restore or context compaction.
- Planning guidance now lives only in the `todo` tool description.

## [0.1.7]

### Fixed

- In fullscreen mode, the plan now sits above the chat without covering messages or interfering with text selection.

### Changed

- Shortened the planning instructions and asked the agent to pause the plan when waiting for your input.

## [0.1.6]

### Changed

- The README menu now links to npm packages on npm and repositories on GitHub.

## [0.1.5]

### Changed

- The README and Pi package gallery now share the same SVG screenshot.

## [0.1.4]

### Fixed

- Long steps now keep the panel background and text color across the ellipsis.

## [0.1.3]

### Changed

- Simplified how plan updates determine the current step.

## [0.1.2]

### Changed

- Updated development dependencies.

## [0.1.1]

### Added

- Pi can now show release notes under **Extension Updates** after future updates.

## [0.1.0]

- Initial release.
