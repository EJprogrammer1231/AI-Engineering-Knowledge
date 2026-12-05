import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createKnowledgeBrain } from "../../universal-installer/src/knowledge-brain.mjs";

const benchmarkDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(benchmarkDirectory, "..", "..");
const datasetBytes = await readFile(path.join(benchmarkDirectory, "dataset.json"));
const dataset = JSON.parse(datasetBytes.toString("utf8"));
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const implementationPath = path.join(repositoryRoot, "universal-installer", "src", "knowledge-brain.mjs");
const testPath = path.join(repositoryRoot, "universal-installer", "test", "knowledge-brain.test.mjs");
const implementationHash = sha256(await readFile(implementationPath));
const testHash = sha256(await readFile(testPath));
const runnerHash = sha256(await readFile(fileURLToPath(import.meta.url)));
const gitHead = execFileSync("git", ["rev-parse", "HEAD"], {
  cwd: repositoryRoot,
  encoding: "utf8"
}).trim();

function sourcePath(root, relativePath) {
  const resolvedRoot = path.resolve(root);
  const resolvedPath = path.resolve(resolvedRoot, ...relativePath.split("/"));
  if (!resolvedPath.startsWith(`${resolvedRoot}${path.sep}`)) {
    throw new Error(`Dataset source escapes the benchmark corpus: ${relativePath}`);
  }
  return resolvedPath;
}

function mean(values) {
  return values.length ? values.reduce((total, value) => total + value, 0) / values.length : null;
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function macroMean(items, field) {
  return mean(items.map((item) => item.metrics[field]));
}

const temporaryRoot = await mkdtemp(path.join(os.tmpdir(), "ai-skills-retrieval-v1-"));
const corpusRoot = path.join(temporaryRoot, "canonical-corpus");
const stateRoot = path.join(temporaryRoot, "brain-state");

try {
  await mkdir(corpusRoot, { recursive: true });
  for (const rootName of dataset.corpus.includeRoots) {
    await cp(
      path.join(repositoryRoot, ...rootName.split("/")),
      path.join(corpusRoot, ...rootName.split("/")),
      { recursive: true }
    );
  }

  const brain = createKnowledgeBrain(corpusRoot, { stateRoot });
  await brain.rebuildIndex({ force: true });
  const index = await brain.readIndex();
  const corpusSources = index.nodes
    .map((node) => ({ path: node.path, sha256: node.hash }))
    .sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
  const sourceSnapshot = corpusSources.map((source) => `${source.path}\t${source.sha256}\n`).join("");
  const corpusSnapshotHash = sha256(sourceSnapshot);
  const sourceHashes = new Map(corpusSources.map((source) => [source.path, source.sha256]));

  for (const query of dataset.queries) {
    for (const source of [...query.relevantSources, ...(query.nearestInsufficientSources || [])]) {
      if (sourceHashes.get(source.path) !== source.sha256) {
        throw new Error(`Judgment source hash does not match the indexed corpus: ${source.path}`);
      }
    }
  }

  const staleSourcePaths = new Set();
  const perQuery = [];

  for (const query of dataset.queries) {
    const result = await brain.search(query.query, {
      limit: dataset.evaluation.limit,
      includeGraph: dataset.evaluation.includeGraph,
      maxContextChars: dataset.evaluation.maxContextChars,
      projectContext: dataset.evaluation.projectContext,
      queryEnhancement: dataset.evaluation.queryEnhancement
    });

    if (result.retrieval.semanticStatus !== "lexical-fallback") {
      throw new Error(`Unexpected semantic mode for ${query.id}: ${result.retrieval.semanticStatus}`);
    }

    for (const rebuilt of result.retrieval.rebuiltSources) staleSourcePaths.add(rebuilt);
    for (const source of result.provenance) {
      const currentHash = sha256(await readFile(sourcePath(corpusRoot, source.path)));
      if (currentHash !== source.hash) staleSourcePaths.add(source.path);
    }

    const retrievedPaths = result.skills.map((skill) => skill.path);
    const deliveredPaths = [...retrievedPaths, ...result.related.map((item) => item.path)];
    const seenDeliveredPaths = new Set();
    const duplicateDelivered = new Set();
    for (const sourcePathValue of deliveredPaths) {
      if (seenDeliveredPaths.has(sourcePathValue)) duplicateDelivered.add(sourcePathValue);
      seenDeliveredPaths.add(sourcePathValue);
    }
    const relevantPaths = new Set(query.relevantSources.map((source) => source.path));
    const retrievedRelevant = retrievedPaths.filter((sourcePathValue) => relevantPaths.has(sourcePathValue));
    const firstRelevantIndex = retrievedPaths.findIndex((sourcePathValue) => relevantPaths.has(sourcePathValue));
    const duplicateCount = retrievedPaths.length - new Set(retrievedPaths).size;
    const returnedCount = retrievedPaths.length;
    const isScored = !query.coverageProbe && relevantPaths.size > 0;
    const nonRelevantCount = returnedCount - retrievedRelevant.length;

    perQuery.push({
      id: query.id,
      category: query.category,
      scored: isScored,
      coverageProbe: query.coverageProbe,
      coverageGap: query.coverageGap || null,
      retrievedPaths,
      deliveredPaths,
      duplicateDeliveredPaths: [...duplicateDelivered].sort(),
      retrievedRelevantPaths: retrievedRelevant,
      metrics: isScored
        ? {
            precisionAt5: retrievedRelevant.length / dataset.evaluation.limit,
            recallAt5: retrievedRelevant.length / relevantPaths.size,
            mrr: firstRelevantIndex === -1 ? 0 : 1 / (firstRelevantIndex + 1),
            irrelevantResultRate: returnedCount ? nonRelevantCount / returnedCount : null,
            duplicateRate: returnedCount ? duplicateCount / returnedCount : null,
            duplicateDeliveredRate: deliveredPaths.length ? duplicateDelivered.size / deliveredPaths.length : null
          }
        : null,
      contextChars: result.contextChars,
      latencyMs: result.latencyMs,
      semanticStatus: result.retrieval.semanticStatus,
      graphRelatedPaths: result.related.map((item) => item.path)
    });
  }

  const finalStatus = await brain.status();
  for (const stale of finalStatus.staleSources) staleSourcePaths.add(stale);
  const scoredQueries = perQuery.filter((item) => item.scored);
  const totalReturned = scoredQueries.reduce((total, item) => total + item.retrievedPaths.length, 0);
  const totalIrrelevant = scoredQueries.reduce(
    (total, item) => total + item.retrievedPaths.length - item.retrievedRelevantPaths.length,
    0
  );
  const totalDuplicates = scoredQueries.reduce(
    (total, item) => total + item.retrievedPaths.length - new Set(item.retrievedPaths).size,
    0
  );
  const scoredDeliveredCount = scoredQueries.reduce((total, item) => total + item.deliveredPaths.length, 0);
  const scoredDeliveredDuplicates = scoredQueries.reduce((total, item) => total + item.duplicateDeliveredPaths.length, 0);
  const latencies = perQuery.map((item) => item.latencyMs);
  const relevantLatencies = scoredQueries.map((item) => item.latencyMs);
  const contextSizes = perQuery.map((item) => item.contextChars);
  const scoredContextSizes = scoredQueries.map((item) => item.contextChars);
  const results = {
    datasetVersion: dataset.version,
    datasetSha256: sha256(datasetBytes),
    runnerSha256: runnerHash,
    retrievalImplementationSha256: implementationHash,
    retrievalTestSha256: testHash,
    gitHead,
    generatedAt: new Date().toISOString(),
    runtime: {
      nodeVersion: process.version,
      platform: process.platform,
      collationLocale: new Intl.Collator().resolvedOptions().locale
    },
    corpus: {
      includeRoots: dataset.corpus.includeRoots,
      nodeCount: corpusSources.length,
      graphEdgeCount: finalStatus.edgeCount,
      indexVersion: index.version,
      sourceSnapshotSha256: corpusSnapshotHash,
      sourceHashes: corpusSources
    },
    configuration: {
      ...dataset.evaluation,
      freshTemporaryIndex: true,
      embeddingModel: null,
      semanticProviderCalls: 0,
      retrievalModes: ["lexical", "graph"]
    },
    perCategory: perQuery,
    aggregate: {
      scoredCategoryCount: scoredQueries.length,
      coverageProbeCount: perQuery.filter((item) => item.coverageProbe).length,
      precisionAt5: macroMean(scoredQueries, "precisionAt5"),
      recallAt5: macroMean(scoredQueries, "recallAt5"),
      mrr: macroMean(scoredQueries, "mrr"),
      irrelevantResultRate: totalReturned ? totalIrrelevant / totalReturned : null,
      duplicateRate: totalReturned ? totalDuplicates / totalReturned : null,
      duplicateDeliveredSourceCount: scoredDeliveredDuplicates,
      duplicateDeliveredRate: scoredDeliveredCount ? scoredDeliveredDuplicates / scoredDeliveredCount : null,
      meanScoredQueryContextChars: mean(scoredContextSizes),
      maxScoredQueryContextChars: scoredContextSizes.length ? Math.max(...scoredContextSizes) : null,
      staleSourceCount: staleSourcePaths.size,
      staleSourcePaths: [...staleSourcePaths].sort(),
      meanContextChars: mean(contextSizes),
      maxContextChars: contextSizes.length ? Math.max(...contextSizes) : null,
      meanLatencyMs: mean(latencies),
      medianLatencyMs: median(latencies),
      maxLatencyMs: latencies.length ? Math.max(...latencies) : null,
      meanScoredQueryLatencyMs: mean(relevantLatencies)
    }
  };

  const outputPath = path.join(benchmarkDirectory, "results.json");
  await writeFile(outputPath, `${JSON.stringify(results, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({
    outputPath,
    datasetVersion: results.datasetVersion,
    sourceSnapshotSha256: results.corpus.sourceSnapshotSha256,
    aggregate: results.aggregate
  }, null, 2));
} finally {
  await rm(temporaryRoot, { recursive: true, force: true });
}
