# 2026-12-29: limits on what one request can use

> Purpose: what changed in how the API reads a request, and what was measured. The decision is K463.

## 1. What was asked

The review of the codebase on 29 December looked at how much memory one request can take. John asked for its findings
to be fixed.

## 2. What changed

- **A write needs its session before its body is read.** The writes open to anybody, such as signing in, take 8 KiB.
- **Other bodies take 512 KiB**, where they took 1 MiB. The largest programme is 128 KiB.
- **Bodies over 32 KiB take turns**, an agent's calls included. An agent's turn starts once its token is checked and its
  whole body has arrived.
- **An import has a limit on its size once parsed**, estimated from the text before parsing it.
- **The programme check** stops at the format's own counts and gives at most 200 problems.

## 3. Worth knowing

- **Parsed JSON is much larger than its text**, up to about 25 times for nested lists, so a limit on bytes alone isn't
  enough.
- **A refused request's exception keeps its parsed body** until a garbage collection. Each large turn starts with one.
- **Measured in a container with 192 MiB and no swap.** The API rests at about 119 MiB there, twice what
  [deployment.md](../docs/deployment.md) says, so 192 MiB leaves little room.
