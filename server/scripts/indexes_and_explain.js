import { pathToFileURL } from 'node:url';
import { INDEX_SPECS, ensureIndexes } from '../src/config/indexes.js';
import { seedBenchmark } from './seed-benchmark-10k.js';

function stages(plan, out = []) {
  if (!plan || typeof plan !== 'object') return out;
  if (plan.stage) out.push(plan.stage);
  for (const k of ['inputStage', 'queryPlan']) if (plan[k]) stages(plan[k], out);
  if (plan.inputStages) plan.inputStages.forEach((p) => stages(p, out));
  return out;
}

async function run(coll, label, query, { sort, projection, limit, hint } = {}) {
  try {
    let cur = coll.find(query, projection ? { projection } : {});
    if (sort) cur = cur.sort(sort);
    if (limit) cur = cur.limit(limit);
    if (hint) cur = cur.hint(hint);
    const ex = await cur.explain('executionStats');
    const s = ex.executionStats;
    const st = stages(ex.queryPlanner.winningPlan);
    const main = st.includes('COLLSCAN') ? 'COLLSCAN' : st.includes('TEXT_MATCH') ? 'TEXT/IXSCAN' : st.includes('IXSCAN') ? 'IXSCAN' : st.join('>');
    return {
      query: label,
      stage: st.includes('PROJECTION_COVERED') ? `${main} (covered)` : main,
      docsExamined: s.totalDocsExamined,
      keysExamined: s.totalKeysExamined,
      returned: s.nReturned,
      ratio: s.nReturned ? +(s.totalDocsExamined / s.nReturned).toFixed(2) : s.totalDocsExamined,
      ms: s.executionTimeMillis,
    };
  } catch (e) {
    return { query: label, stage: `n/a (${e.codeName ?? 'error'})`, docsExamined: '-', keysExamined: '-', returned: '-', ratio: '-', ms: '-' };
  }
}

export function buildQueries() {
  const from = new Date();
  const to = new Date(Date.now() + 14 * 86400000);
  return [
    ['1 Feed: status+area+time range', { status: 'open', pickup_area: 'Gulshan-e-Iqbal', departure_time: { $gte: from, $lte: to } }, { sort: { departure_time: 1 } }],
    ['2 Keyset page (open, seats>0)', { status: 'open', seats_available: { $gt: 0 }, departure_time: { $gt: from } }, { sort: { departure_time: 1, _id: 1 }, limit: 10 }],
    ['3 Multikey stop lookup', { stops: 'Nipa Chowrangi' }, {}],
    ['4 Weighted $text search', { $text: { $search: 'Gulshan Nipa' } }, {}],
    ['5 Covered listing preview', { pickup_area: 'Johar', departure_time: { $gte: from, $lte: to } }, { projection: { _id: 0, pickup_area: 1, departure_time: 1, fare_per_seat_pkr: 1, seats_available: 1 } }],
  ];
}

export async function runBenchmark(db) {
  const coll = db.collection('ride_posts');
  const count = await coll.countDocuments();
  if (count < 10_000) await seedBenchmark(db, 10_000);
  const total = await coll.countDocuments();
  console.log(`\nride_posts documents: ${total}`);

  // BEFORE: drop everything except _id
  await coll.dropIndexes();
  const queries = buildQueries();
  const before = [];
  for (const [label, q, o] of queries) before.push(await run(coll, label, q, o));
  console.log('\n=== BEFORE indexes (only _id) ===');
  console.table(before);

  // AFTER
  await ensureIndexes(db);
  const after = [];
  for (const [label, q, o] of queries) after.push(await run(coll, label, q, o));
  console.log('\n=== AFTER indexes ===');
  console.table(after);

  const comparison = queries.map((_, i) => ({
    query: after[i].query,
    before: before[i].stage,
    after: after[i].stage,
    docs_before: before[i].docsExamined,
    docs_after: after[i].docsExamined,
    ratio_after: after[i].ratio,
  }));
  console.log('\n=== COLLSCAN vs IXSCAN summary ===');
  console.table(comparison);

  // $indexStats + data/index size ratio
  const stats = await coll.aggregate([{ $indexStats: {} }]).toArray();
  console.log('\n=== $indexStats (ride_posts) ===');
  console.table(stats.map((s) => ({ name: s.name, ops: Number(s.accesses.ops) })));
  try {
    const cs = await db.command({ collStats: 'ride_posts' });
    console.log(`dataSize=${cs.size} indexSize=${cs.totalIndexSize} index/data ratio=${(cs.totalIndexSize / cs.size).toFixed(2)}`);
  } catch {
    console.log('collStats unavailable on this server.');
  }
  console.log(`Defined indexes: ${INDEX_SPECS.length} across 4 collections.`);
  return { before, after, comparison };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { connectDatabase, closeDatabase } = await import('../src/config/database.js');
  const db = await connectDatabase();
  await runBenchmark(db);
  await closeDatabase();
}
