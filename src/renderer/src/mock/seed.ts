import type { AppState, Message, NodeStatus, Session, ThreadNode } from '../types';
import { KB } from './knowledge';

const DAM_ROOT = `A dam is a barrier across a river that holds water back so it piles up behind it in a **reservoir**. Once the water is stored, it can be released on purpose — for drinking water, irrigation, **flood control**, or to generate electricity.

The hardest job a dam has is resisting **hydrostatic pressure**: the push of the water, which grows with depth. At the bottom of a 100 m deep reservoir, every square metre of the dam face carries roughly 100 tonnes of force. Engineers handle this in two main ways:

- A **gravity dam** is so massive that its own weight keeps it from sliding or tipping over.
- An **arch dam** curves upstream and pushes the load sideways into the canyon walls, so it can be far thinner.

Water also has to leave in a controlled way. In a hydroelectric dam, water rushes down a **penstock** — a huge steel-lined pipe — and spins a **turbine** connected to a **generator**. When the reservoir gets too full, the excess goes down a **spillway** instead of pouring over the top of the dam, which could erode and destroy it.

Over decades, two slower problems build up: rivers carry **sediment** that settles in the reservoir and eats into its storage, and migrating fish need a way past the wall, often a **fish ladder**.`;

const SPILLWAY_FOLLOWUP = `It depends a lot on the dam. Many large dams have two kinds:

- A **service spillway** that handles routine high flows — on rivers with big spring snowmelt it might run for weeks almost every year.
- An **emergency spillway** that's only meant for extreme floods. Some have never been used at all.

Operators prefer to send water through the turbines whenever they can, since spilled water generates no electricity. The spillway only takes over when inflow is more than the turbines and outlets can pass.`;

const RUST_ROOT = `**Ownership** is Rust's system for managing memory without a garbage collector. Every value has exactly one owner — a variable — and when that owner goes out of scope, the value is cleaned up automatically. Rust calls this **drop**.

Three rules hold it together:

- Each value has a single owner at a time.
- Assigning a value to another variable, or passing it to a function, **moves** it — the old variable can't be used any more.
- You can temporarily lend a value out through **references** instead of moving it. This is called **borrowing**.

The compiler enforces all of this with the **borrow checker**, which rejects programs where a reference might outlive the data it points to, or where data could change while someone else is reading it. How long each reference stays valid is what **lifetimes** describe.`;

interface NodeSpec {
  id: string;
  parent: string | null;
  title: string;
  question: string;
  answer: string;
  quote?: string;
  /** Message in the parent this branch grew from; defaults to the parent's first answer. */
  fromMessage?: string;
  status?: NodeStatus;
  followUps?: [question: string, answer: string][];
}

function buildSession(id: string, title: string, specs: NodeSpec[], t0: number): Session {
  const nodes: Record<string, ThreadNode> = {};
  specs.forEach((s, i) => {
    const messages: Message[] = [
      { id: `${s.id}_q`, role: 'user', content: s.question },
      { id: `${s.id}_a`, role: 'assistant', content: s.answer },
    ];
    s.followUps?.forEach(([q, a], j) => {
      messages.push({ id: `${s.id}_f${j}q`, role: 'user', content: q });
      messages.push({ id: `${s.id}_f${j}a`, role: 'assistant', content: a });
    });
    nodes[s.id] = {
      id: s.id,
      parentId: s.parent,
      title: s.title,
      anchor: s.parent ? { messageId: s.fromMessage ?? `${s.parent}_a`, quote: s.quote } : undefined,
      messages,
      childIds: [],
      status: s.status ?? 'exploring',
      createdAt: t0 + i * 60_000,
    };
  });
  for (const s of specs) if (s.parent) nodes[s.parent].childIds.push(s.id);
  return { id, title, rootId: specs[0].id, nodes, createdAt: t0 };
}

export function createSeedState(version: number): AppState {
  const now = Date.now();

  const dams = buildSession(
    's_dams',
    'How dams work',
    [
      { id: 'd_root', parent: null, title: 'How does a dam actually work?', question: 'How does a dam actually work?', answer: DAM_ROOT },
      {
        id: 'd_hyd', parent: 'd_root', title: 'Hydrostatic pressure', quote: 'hydrostatic pressure', status: 'understood',
        question: 'Explain “hydrostatic pressure” more simply.', answer: KB.hydrostatic.body,
      },
      {
        id: 'd_spill', parent: 'd_root', title: 'Spillway', quote: 'spillway', status: 'understood',
        question: 'What does “spillway” mean here?', answer: KB.spillway.body,
        followUps: [['Do spillways get used every year?', SPILLWAY_FOLLOWUP]],
      },
      {
        id: 'd_cav', parent: 'd_spill', title: 'Cavitation', quote: 'cavitation',
        question: 'Why does “cavitation” damage concrete?', answer: KB.cavitation.body,
      },
      {
        id: 'd_aer', parent: 'd_cav', title: 'Aeration ramps', quote: 'Aeration ramps',
        question: 'Can you give me a concrete example of “Aeration ramps”?', answer: KB.aeration.body,
      },
      {
        id: 'd_emerg', parent: 'd_spill', title: 'Emergency spillway', quote: 'emergency spillway', fromMessage: 'd_spill_f0a',
        question: 'What does “emergency spillway” mean here?', answer: KB.emergencySpillway.body,
      },
      {
        id: 'd_pen', parent: 'd_root', title: 'Penstock', quote: 'penstock',
        question: 'What does “penstock” mean here?', answer: KB.penstock.body,
      },
      {
        id: 'd_wh', parent: 'd_pen', title: 'Water hammer', quote: 'water hammer', status: 'understood',
        question: 'Why does “water hammer” matter here?', answer: KB.waterHammer.body,
      },
    ],
    now - 3 * 3_600_000,
  );

  const rust = buildSession(
    's_rust',
    'Rust ownership',
    [
      { id: 'r_root', parent: null, title: 'What is ownership in Rust?', question: 'What is ownership in Rust?', answer: RUST_ROOT },
      {
        id: 'r_bc', parent: 'r_root', title: 'Borrow checker', quote: 'borrow checker',
        question: 'What does “borrow checker” mean here?', answer: KB.borrowChecker.body,
      },
    ],
    now - 26 * 3_600_000,
  );

  return {
    version,
    sessions: { [dams.id]: dams, [rust.id]: rust },
    sessionOrder: [dams.id, rust.id],
    activeSessionId: dams.id,
    nav: {
      [dams.id]: { path: ['d_root', 'd_spill', 'd_cav'], focus: 2, start: 0 },
      [rust.id]: { path: ['r_root'], focus: 0, start: 0 },
    },
    view: 'panes',
    sidebarOpen: true,
  };
}
