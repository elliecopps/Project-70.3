# ADR 0005 — Weekly proposal approval

## Context

A coach review can use an athlete's workout reports and plan history to propose changes. The athlete may log a workout or edit the calendar while a draft is open. The approval operation needs to preserve the decision, the workouts already recorded, and the source state the athlete reviewed.

## Decision

Store proposals with an owner, active plan, local week, base plan version and a bounded list of session changes. A database trigger captures the original session fields. Authenticated athletes can read and create their own pending rows. A decision RPC checks ownership and locks the proposal, plan and candidate sessions. It rejects changed, elapsed or completed sessions. Approval writes the calendar and a before/after revision in one transaction. Rejection records a reason with no calendar writes. Activity insertion serializes on the same session row.

Use structured athlete reports to identify repeated fatigue and missed pace targets. The first recovery option skips a single future workout chosen by the athlete. Keep rejection feedback in the athlete's account and exclude a recently rejected option from the draft list.

## Alternatives and tradeoffs

Applying suggested changes from the app as individual writes could leave a partially applied plan or race with a new activity. Replacing a week wholesale would risk losing activity links and manual edits. Copying complete plans on every change simplifies reconstruction but duplicates unchanged calendar data. Recording changed sessions keeps stable IDs and captures the history of approvals, while existing manual moves continue to use their own audit records.

This slice prepares proposals when the athlete opens the review and answers a question. Scheduled reviews, broader workout modifications and evidence-based training prescriptions require separate work and review.

The revision audit identifies the target sessions and their exact states. Proposals currently retain an observation summary. They do not persist links to the activity reports used to draft it.
