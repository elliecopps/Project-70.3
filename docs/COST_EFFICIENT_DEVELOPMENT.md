# Cost-efficient development practices

**Objective:** Deliver production-quality software while minimizing unnecessary AI token consumption and development costs.

## Model selection

- Use the most economical capable model for each task.
- Prefer Sol at Standard speed for ordinary implementation, debugging, refactoring and testing.
- Do not use Astra unless specifically requested by the user.
- Reserve high reasoning effort for complex architectural decisions, security-sensitive code or difficult debugging.
- Model and reasoning settings must be selected in Codex's interface; do not assume these instructions automatically change them.

## Efficient context management

- Read `AGENTS.md` and the relevant project documentation before beginning.
- Inspect only files relevant to the current task. Avoid repeatedly reading the entire repository.
- Reuse established architectural decisions instead of reconsidering them without a concrete reason.
- Avoid generating unnecessary documentation, summaries or exploratory alternatives.
- When a task is sufficiently clear, implement it without repeated clarification.

## Efficient implementation

- Break large features into small, testable changes.
- Use existing libraries and abstractions where appropriate.
- Avoid unnecessary dependencies, premature optimization and speculative functionality.
- Prefer targeted edits over rewriting entire files.
- Run focused tests during development and the full required quality checks before opening a PR.
- Do not repeatedly run the same failing command without diagnosing the problem.

## Budget safeguards

- Do not upgrade models, enable premium speed modes, purchase credits or initiate unusually expensive workflows without my approval.
- For unusually broad tasks, provide a short implementation plan and identify likely cost or complexity before proceeding.
- Avoid unnecessary parallel agents and repeated full-project analyses.
- If a task can be completed reliably with a simpler approach, prefer it.

## Quality requirements

Cost optimization must never come at the expense of correctness, security, maintainability, accessibility or meaningful tests.

All existing requirements in `docs/ENGINEERING_STANDARDS.md` remain mandatory.

## Completion

At the end of each task, provide a concise summary of:

- What changed.
- Tests executed and their results.
- Any important architectural decisions.
- Outstanding limitations.
- The pull request link.

Do not generate lengthy reports unless requested.
