# Agent entrypoint

Before durable work in this repository:

1. Read `contracts/TRONC_COMMUN.md`.
2. Read `CONTRACT.md`.
3. Read `QUESTLOG.md`.
4. Read `docs/provenance/seed-b07be20.md`.
5. Reconstruct current HEAD and tree state.
6. Run the smallest falsification gate relevant to the intended change.
7. After closing or materially requalifying any Main Quest, return a visible checkpoint to the human chat/session before entering the next Main Quest.

The Main Quest checkpoint is an entropy-reduction boundary. It must summarize current truth, evidence, remaining gaps and the next mandatory Main Quest. It does not silently request approval unless authority actually changes.

Core reminders:
- Truth before success.
- Provider facts do not define ontology.
- `[in.gnu6]` owns the scene, not the product.
- Renderer authority must not amplify into semantic authority.
- RED is valid knowledge.
- Repository tension-atoi/in.gnu6 is PUBLIC on GitHub as of 2026-10-10 (verified). Review privacy/provenance/licensing; no public API, npm publishing or distribution contract is authorized.
- Since 2026-12-12 (operator decision), the canonical repository is the private forge `gnu6/in.gnu6` on `operations.lab.local`. Work happens on branches there; `main` takes a change only through a merge request with the forge pipeline green (`.gitlab-ci.yml`: lint, types and tests in `node:22-bookworm`). GitHub `gnu6dotlive/in.gnu6` is the publication mirror of `main` and the protected tags: no work branches and no pull requests there. Prove the gate locally first (`npm run lint && npm run typecheck && npm test`): the forge pipeline is not a test bench.
- Compress mechanics. Preserve reality.
