/**
 * Mock knowledge base. Selecting a term that matches a key returns that entry,
 * so the demo topics can be explored several levels deep. Anything unmatched
 * gets a placeholder answer from agent.ts.
 */
export interface KBEntry {
  keys: string[];
  body: string;
}

export const KB: Record<string, KBEntry> = {
  // ── Dams ──────────────────────────────────────────────────────────────
  reservoir: {
    keys: ['reservoir'],
    body: `A **reservoir** is the artificial lake that forms behind a dam. Its job is to store water when there's plenty — spring snowmelt, the rainy season — and release it when it's needed.

Operators think of a reservoir in layers:

- **Dead storage** at the bottom, below the lowest outlet, which can't be drained.
- The **conservation pool**, used for water supply, irrigation and power.
- The **flood-control pool** at the top, deliberately kept empty to catch big storms.

Reservoirs change the river around them too. They trap **sediment**, alter the temperature of the water downstream, and flood land upstream — which is why building one is always a trade-off.`,
  },
  floodControl: {
    keys: ['flood control', 'flood-control pool'],
    body: `**Flood control** means keeping part of the reservoir empty on purpose. Ahead of the wet season, operators draw the water level down so the reservoir can absorb a big inflow and then release it slowly, cutting the peak flow downstream.

It's a balancing act. Keep too much space empty and you lose water for supply and power; keep too little and a large storm forces big releases through the **spillway** at the worst possible moment.`,
  },
  hydrostatic: {
    keys: ['hydrostatic pressure', 'hydrostatic'],
    body: `In plain terms: water is heavy, and the deeper you go, the more water is stacked above you, pushing down and outward.

Pressure grows in a straight line with depth — every 10 metres of water adds about one atmosphere (roughly 100 kPa). That's why a dam is shaped like a triangle in cross-section: thick at the base where the push is greatest, thin at the top where there's hardly any.

The force pushes **horizontally** against the dam face, trying to slide it downstream or tip it over. There's a sneakier version too: water seeps into the foundation and pushes **up** on the base of the dam. That's called **uplift pressure**, and it's why dams have drainage galleries to relieve it.`,
  },
  uplift: {
    keys: ['uplift pressure', 'uplift'],
    body: `**Uplift pressure** is water pushing upward on the base of a dam. Water seeps through the rock foundation from the reservoir side and, trapped beneath the dam, presses up against it.

That upward force effectively makes the dam lighter — bad news for a **gravity dam**, which relies on its weight to resist sliding. Engineers fight it two ways:

- A **grout curtain**: cement injected deep into the rock under the upstream face to choke off seepage.
- **Drainage holes** drilled into the foundation and connected to galleries inside the dam, so water escapes before pressure builds.`,
  },
  gravityDam: {
    keys: ['gravity dam'],
    body: `A **gravity dam** holds back water purely through its own weight. It's typically a massive triangular block of concrete or masonry, wide at the base and narrow at the top.

The design has to pass two checks: the water must not be able to **slide** the dam downstream along its foundation, and it must not be able to **overturn** it, tipping it over its downstream toe. Weight resists both — helped by friction with the bedrock.

Gravity dams are simple and forgiving, but they need enormous amounts of material and a strong foundation. **Uplift pressure** under the base is their main enemy, because it effectively makes the dam lighter.`,
  },
  archDam: {
    keys: ['arch dam'],
    body: `An **arch dam** curves upstream, like a bow facing the water. Instead of resisting the water with weight, it acts like a horizontal arch: the water pushes on the curve, and the load is redirected sideways into the canyon walls, called the **abutments**.

Because the concrete is mostly in compression — which concrete handles extremely well — an arch dam can be remarkably thin. Some are only a few metres thick at the crest despite standing well over 200 m tall.

The catch is geology. Arch dams only work in narrow canyons with very strong rock on both sides; if an abutment moves, the whole structure is at risk.`,
  },
  abutment: {
    keys: ['abutment'],
    body: `The **abutments** are the sides of the valley that a dam is keyed into. For an arch dam they do most of the work, carrying the sideways **thrust** from the water.

Before construction, geologists map every joint and fault in the abutment rock, and the rock is often grouted to seal cracks. The 1959 Malpasset Dam failure in France is the classic warning: the arch itself was sound, but the rock foundation beneath one side gave way.`,
  },
  spillway: {
    keys: ['spillway'],
    body: `A **spillway** is the dam's safety valve: a dedicated channel that carries excess water past the structure in a controlled way, so the reservoir never overtops the dam itself.

Most large spillways have three parts:

- **Gates** at the top that operators open to control how much water leaves.
- A steep concrete **chute** where the water accelerates — at a big dam it can exceed 30 m/s.
- A **stilling basin** at the bottom that slows the water down before it rejoins the river.

That last step matters because fast water is destructive. The whole design is really about **energy dissipation**: turning the water's speed into turbulence before it can scour the riverbed. At very high speeds, a second problem appears — **cavitation**, which can tear chunks out of solid concrete.`,
  },
  chute: {
    keys: ['chute'],
    body: `The **chute** is the steep concrete channel of a spillway. Water accelerates down it, so it's built smooth and strong, with joints sealed so high-speed flow can't get underneath the slabs.

That last detail matters: if water gets beneath a slab, the pressure can lift it right off its foundation. Chutes use **underdrains** and rock anchors to prevent this, and on tall chutes, **aeration ramps** protect the surface against cavitation.`,
  },
  stillingBasin: {
    keys: ['stilling basin'],
    body: `A **stilling basin** is a concrete pool at the foot of a spillway. Its job is to slow down water that has just come screaming down the chute before it re-enters the river.

It does this by forcing a **hydraulic jump**: the fast, shallow flow suddenly becomes slow and deep, churning violently as it does. Baffle blocks and an end sill hold the jump in place. Without a basin, the water would dig a deep scour hole in the riverbed — potentially undermining the dam.`,
  },
  hydraulicJump: {
    keys: ['hydraulic jump'],
    body: `A **hydraulic jump** is what happens when fast, shallow water suddenly slows down and gets deep. You can see one in your kitchen sink: the thin, fast film of water spreading out from where the tap hits suddenly rises into a ring.

In that abrupt transition a lot of energy is destroyed — converted into turbulence, noise and a little heat. Engineers use that on purpose in **stilling basins**, where a well-designed jump can dissipate most of the flow's energy in a short distance.`,
  },
  energyDissipation: {
    keys: ['energy dissipation'],
    body: `**Energy dissipation** is the core idea behind spillway design. Water falling 100 m picks up a lot of kinetic energy, and if it reaches the river with that energy intact, it erodes the bed and banks — and potentially the dam's own foundation.

So engineers deliberately waste that energy:

- **Stilling basins** force a hydraulic jump.
- **Ski-jump buckets** throw the water into the air so it breaks up and lands far from the dam.
- **Stepped spillways** make the water tumble down a staircase, losing energy at every step.`,
  },
  cavitation: {
    keys: ['cavitation'],
    body: `**Cavitation** happens when fast-moving water drops below its vapor pressure and briefly boils — not because it's hot, but because the pressure is so low. Tiny **vapor bubbles** form wherever the flow speeds up, such as just past a small bump or crack in the chute.

The damage comes when those bubbles drift into a higher-pressure zone and collapse. Each collapse is violent: it fires a microscopic jet of water at the surface and sends out a shockwave. One bubble does nothing; millions per second, hitting the same spot, will pit and eventually hollow out concrete or steel.

The fix is surprisingly simple: add air. **Aeration ramps** in the chute floor kick the flow up and pull air underneath it, and air-filled water cushions the collapses. Glen Canyon Dam learned this the hard way in 1983, when cavitation during a major flood tore deep holes in its spillway tunnels; aerators were added afterwards.`,
  },
  vapor: {
    keys: ['vapor pressure', 'vapor bubbles', 'vapour pressure'],
    body: `Every liquid has a **vapor pressure** — the pressure below which it starts turning into vapor. At room temperature, water's is very low: about 2–3% of atmospheric pressure. Normally the water around us is far above it.

But **Bernoulli's principle** says that where water speeds up, its pressure drops. Over a bump in a fast chute, the local pressure can briefly dip below vapor pressure, and the water flashes into tiny bubbles — boiling at cold temperatures. Those are the bubbles whose collapse causes cavitation damage.`,
  },
  aeration: {
    keys: ['aeration ramps', 'aeration ramp', 'aerators', 'aeration'],
    body: `Picture a smooth concrete chute with a small wedge built across its full width — maybe 20–30 cm tall. When the high-speed water hits it, the flow launches off like a ski jump and lands a few metres downstream.

Underneath that jet there's a gap, and **air ducts** built into the chute walls feed air into it. The water sucks that air in as it lands, so for a long stretch downstream it flows as a frothy air–water mix instead of solid water.

Lab work going back to the 1950s found that roughly 7–8% air near the concrete surface is enough to all but eliminate cavitation damage. That's why you'll see these ramps repeated along tall chutes: the air gradually escapes, so it has to be put back in.`,
  },
  penstock: {
    keys: ['penstock'],
    body: `A **penstock** is the large pipe or tunnel that carries water from the reservoir down to the turbines. It's built steep and smooth, because the whole point is to deliver water to the turbine with as much pressure as possible.

That pressure comes from **head** — the height difference between the reservoir surface and the turbine. More head means more energy per litre of water, which is why tall dams generate so much power.

Penstocks have to be extremely strong; they're usually steel-lined and can be several metres across. Their most dangerous moment isn't normal operation but sudden change: if a valve closes quickly, the moving column of water slams to a stop and causes a pressure spike called **water hammer**. Many plants add a **surge tank** to absorb it.`,
  },
  head: {
    keys: ['head', 'hydraulic head'],
    body: `**Head** is the vertical distance the water falls — from the reservoir surface down to the turbine. It's the single most important number in hydropower.

The power available is roughly **P = ρ · g · Q · H**: water density × gravity × flow rate × head. Double the head and you double the power from the same amount of water. That's why mountain plants can make a lot of electricity from small streams, while river plants with little head need enormous flows.`,
  },
  waterHammer: {
    keys: ['water hammer'],
    body: `Water is heavy and nearly incompressible, so a long column of it moving through a penstock carries enormous momentum. If a valve or turbine gate shuts in a fraction of a second, all that momentum has to go somewhere — and it turns into a **pressure wave** that races back up the pipe at roughly 1,000 m/s.

That wave can push pressure far above normal operating levels, enough to burst a pipe or damage the turbine. It then bounces back and forth until friction damps it out.

You've probably heard a tiny version at home: the bang in the pipes when a tap is shut off quickly. Engineers manage it in two ways:

- Close gates **slowly** and in a controlled sequence.
- Give the pressure somewhere to go, such as a **surge tank** — an open vertical shaft where the water can rise and fall.`,
  },
  surgeTank: {
    keys: ['surge tank'],
    body: `A **surge tank** is a tall, open-topped shaft connected to the penstock, usually close to the powerhouse. Think of it as a pressure-relief valve made of water.

When the turbine gates close suddenly, the water column doesn't have to slam to a stop: it keeps moving — up into the surge tank, where it rises, slows, and then sloshes back down. That turns a violent **water hammer** spike into a slow oscillation the system can handle. Surge tanks matter most on plants with long tunnels between the reservoir and the turbines.`,
  },
  turbine: {
    keys: ['turbine'],
    body: `A **turbine** turns the energy of moving, pressurised water into rotation. Water arriving from the penstock is directed onto curved blades; as it pushes past them, the runner spins, and a shaft carries that rotation up to a **generator**.

Different turbines suit different conditions:

- **Francis turbines** — the workhorse for medium heads; water spirals in and exits downward.
- **Kaplan turbines** — look like ship propellers; great for low head and high flow.
- **Pelton wheels** — buckets struck by high-speed jets; used for very high heads.

Large hydro turbines can convert over 90% of the water's energy into mechanical power, making them some of the most efficient machines ever built.`,
  },
  francis: {
    keys: ['francis turbine', 'francis turbines', 'francis'],
    body: `A **Francis turbine** is the most widely used design in big hydroelectric plants. Water enters a snail-shaped **spiral casing** that feeds it evenly around the runner. Adjustable **wicket gates** set the flow rate, and the water passes inward through curved blades, giving up its energy, before dropping out the bottom through the **draft tube**.

It's a *reaction* turbine: the runner is fully submerged and driven by both the pressure and the speed of the water. That makes it efficient across a wide range of heads, from a few tens of metres to several hundred.`,
  },
  generator: {
    keys: ['generator'],
    body: `The **generator** sits on top of the turbine shaft. As the shaft spins, a large rotor carrying electromagnets turns inside a ring of copper windings — the stator — and the changing magnetic field induces an electric current.

The generator has to spin at a precise speed to stay in sync with the grid's frequency (50 or 60 Hz), so the **wicket gates** constantly adjust the water flow as demand changes. Hydro can ramp up or down within minutes, which makes it valuable for balancing grids with lots of solar and wind.`,
  },
  sediment: {
    keys: ['sediment', 'sedimentation', 'silt'],
    body: `Rivers carry a constant load of **sediment** — sand, silt and gravel. When the river reaches a reservoir and slows down, that sediment settles out, starting with the coarsest material at the upstream end.

Reservoirs worldwide are estimated to lose somewhere around 0.5–1% of their storage each year this way. Over a century that adds up, and some smaller reservoirs have filled almost completely.

Operators fight back with **flushing** (drawing the reservoir down so the river scours sediment out), **sluicing** (passing sediment-heavy flood water straight through), or **dredging**, which works but is expensive. Downstream, the river is starved of sediment and often erodes its own bed and delta.`,
  },
  fishLadder: {
    keys: ['fish ladder', 'fish pass'],
    body: `A **fish ladder** gives migrating fish like salmon a way past a dam. It's a series of small stepped pools rising alongside the dam, each a little higher than the last, with water flowing down through them.

Fish work their way up by leaping or swimming through openings from pool to pool, resting in between. For very tall dams, ladders become impractical, so some use **fish lifts** or even trap-and-truck programmes. Getting young fish safely back *downstream* — past the turbines — is often an even harder problem.`,
  },
  emergencySpillway: {
    keys: ['emergency spillway'],
    body: `An **emergency spillway** is a last line of defence, built for floods far bigger than anything the dam normally sees. It's often just a lower section of the rim — sometimes an unlined channel cut into rock or earth, or a **fuse plug**: an earthen embankment designed to wash away on purpose once water rises high enough.

Because it's rarely tested by real floods, it's easy to neglect. In 2017, Oroville Dam's emergency spillway in California was used for the first time since the dam opened in 1968, and erosion below it advanced so quickly that close to 190,000 people downstream were ordered to evacuate.`,
  },
  fusePlug: {
    keys: ['fuse plug'],
    body: `A **fuse plug** is an embankment built to fail — deliberately. It's a section of earth or gravel fill set slightly lower than the main dam crest, sitting in front of an emergency spillway channel.

In a normal year it just looks like part of the dam. In an extreme flood, water overtops the plug first, quickly erodes it away, and opens up the spillway channel to carry the flood. Afterwards it's rebuilt. It's a cheap way to get a huge amount of spill capacity that you hope never to use.`,
  },

  // ── Rust ──────────────────────────────────────────────────────────────
  borrowChecker: {
    keys: ['borrow checker'],
    body: `The **borrow checker** is the part of the Rust compiler that enforces the borrowing rules at compile time. Its core rule is simple: at any moment, you can have either **many shared references** (\`&T\`) or **exactly one mutable reference** (\`&mut T\`) to a value — never both.

That rule prevents data races and a whole class of bugs like **iterator invalidation**, where you modify a collection while looping over it. Because it all happens at compile time, there's no runtime cost.

The frustrating part while you're learning is that it's conservative: it sometimes rejects code that would actually be fine. **Non-lexical lifetimes**, introduced in Rust 2018, made it much smarter about when a borrow really ends.`,
  },
  move: {
    keys: ['move', 'moves', 'moved', 'move semantics'],
    body: `A **move** transfers ownership of a value from one variable to another. After \`let b = a;\` with a \`String\`, \`b\` owns the heap data and \`a\` can no longer be used — the compiler will stop you if you try.

Rust does this instead of copying because copying heap data is expensive, and having two owners would mean the memory gets freed twice. Small, simple types like integers implement **\`Copy\`**, so they're duplicated instead of moved. If you really want a deep copy of something bigger, you ask for it explicitly with **\`.clone()\`**.`,
  },
  borrowing: {
    keys: ['borrowing', 'borrow', 'references', 'reference'],
    body: `**Borrowing** means using a value through a **reference** without taking ownership of it. \`&value\` creates a shared reference you can read through; \`&mut value\` creates a mutable one you can change it through.

The owner keeps the value, and the borrow has to end before the owner goes away. That's what lets you pass a big \`Vec\` to a function without moving it: \`fn total(v: &Vec<i32>)\` borrows the vector, reads it, and hands it back automatically when the function returns.`,
  },
  lifetimes: {
    keys: ['lifetimes', 'lifetime'],
    body: `A **lifetime** is the compiler's name for the span of code where a reference is valid. Most of the time Rust infers them and you never write them down.

You only have to spell them out when the compiler can't tell how references relate — classically a function like \`fn longest<'a>(a: &'a str, b: &'a str) -> &'a str\`. The \`'a\` doesn't change how long anything lives; it's a promise that the returned reference won't outlive either input.`,
  },
  drop: {
    keys: ['drop', 'dropped'],
    body: `**Drop** is what happens when a value's owner goes out of scope: Rust calls its destructor and frees its resources, right there, deterministically. No garbage collector has to come by later.

This works for more than memory. A file handle closes when dropped, a lock guard releases its lock, a network socket shuts. The pattern — tying a resource's cleanup to an owner's scope — is often called **RAII**, a name borrowed from C++.`,
  },
  gc: {
    keys: ['garbage collector', 'garbage collection'],
    body: `A **garbage collector** is a runtime component — in languages like Java, Go or Python — that periodically finds memory nobody can reach any more and frees it.

It's convenient, but it costs something: extra memory headroom, CPU time, and pauses whose timing you don't fully control. Rust's ownership rules let the compiler work out *exactly* where each value can be freed, so it gets automatic cleanup without a collector running alongside your program.`,
  },

  // ── Generic learning scaffolds (used by brand-new topics) ─────────────
  mentalModel: {
    keys: ['mental model'],
    body: `A **mental model** is your internal picture of how something works — simplified, but good enough to make predictions. *(Mock answer: in the real app an agent would build this for your specific topic.)*

Good mental models usually have three parts:

- A small set of **moving parts** and what each one does.
- The **cause-and-effect links** between them.
- A sense of the **boundaries** — the situations where the model stops being accurate.

A quick test: can you predict what happens if one part changes? If yes, your model is working.`,
  },
  coreConcepts: {
    keys: ['core concepts', 'core concept', 'fundamentals'],
    body: `The **core concepts** are the handful of ideas everything else is built from. *(Mock answer — a real agent would list them for your topic.)*

A useful way to find them is to ask which terms keep showing up in every explanation. Learn those first and in depth; most of the remaining vocabulary turns out to be combinations or special cases of them.`,
  },
  edgeCases: {
    keys: ['edge cases', 'edge case'],
    body: `**Edge cases** are the situations where the simple explanation stops working. *(Mock answer.)*

They're worth exploring once the basics click, because they show you *why* the rules are what they are. Asking "when does this break?" is one of the fastest ways to turn memorised facts into real understanding.`,
  },
  misconceptions: {
    keys: ['common misconceptions', 'misconceptions', 'misconception'],
    body: `**Common misconceptions** are the wrong-but-intuitive ideas most people pick up first. *(Mock answer.)*

They're useful to surface early: an explanation that directly says "you might expect X, but actually Y" sticks much better than one that only states Y.`,
  },
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Best (longest-key) knowledge-base match in a piece of text. */
export function findEntry(text: string, excludeTitle?: string): KBEntry | undefined {
  const t = text.toLowerCase();
  const exclude = excludeTitle?.toLowerCase();
  let best: { entry: KBEntry; len: number } | undefined;
  for (const entry of Object.values(KB)) {
    if (exclude && entry.keys.some((k) => exclude.includes(k))) continue;
    for (const k of entry.keys) {
      const re = new RegExp(`(^|[^a-z])${escapeRe(k)}(s|es)?([^a-z]|$)`);
      if (re.test(t) && (!best || k.length > best.len)) best = { entry, len: k.length };
    }
  }
  return best?.entry;
}
