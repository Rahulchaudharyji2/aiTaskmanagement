import { knowledgeBase } from '../data/knowledgeBase.js';

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'been',
  'but',
  'by',
  'can',
  'do',
  'does',
  'each',
  'for',
  'from',
  'has',
  'have',
  'how',
  'if',
  'in',
  'into',
  'is',
  'it',
  'its',
  'must',
  'not',
  'of',
  'on',
  'or',
  'our',
  'should',
  'so',
  'such',
  'than',
  'that',
  'the',
  'their',
  'them',
  'then',
  'there',
  'these',
  'they',
  'this',
  'to',
  'was',
  'we',
  'were',
  'what',
  'when',
  'which',
  'who',
  'will',
  'with',
  'would',
]);

function normalizeToken(token) {
  if (token.length > 4 && token.endsWith('ies')) {
    return `${token.slice(0, -3)}y`;
  }
  if (token.length > 5 && token.endsWith('ing')) {
    return token.slice(0, -3);
  }
  if (token.length > 4 && token.endsWith('ed')) {
    return token.slice(0, -2);
  }
  if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) {
    return token.slice(0, -1);
  }
  return token;
}

function tokenize(text) {
  if (typeof text !== 'string') {
    return [];
  }

  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token))
    .map(normalizeToken);
}

function computeTermFrequencies(tokens) {
  const counts = new Map();
  if (tokens.length === 0) {
    return counts;
  }

  for (const token of tokens) {
    counts.set(token, (counts.get(token) || 0) + 1);
  }

  const tf = new Map();
  for (const [term, count] of counts.entries()) {
    tf.set(term, count / tokens.length);
  }
  return tf;
}

function computeVectorNorm(vector) {
  let sumSquares = 0;
  for (const weight of vector.values()) {
    sumSquares += weight * weight;
  }
  return Math.sqrt(sumSquares);
}

function cosineSimilarity(vecA, normA, vecB, normB) {
  if (normA === 0 || normB === 0) {
    return 0;
  }

  let dotProduct = 0;
  for (const [term, weightA] of vecA.entries()) {
    const weightB = vecB.get(term);
    if (weightB !== undefined) {
      dotProduct += weightA * weightB;
    }
  }

  return dotProduct / (normA * normB);
}

function buildIndex(docs) {
  const docTokensList = docs.map((doc) => ({
    doc,
    tokens: tokenize(`${doc.title} ${doc.title} ${doc.content}`),
  }));

  const totalDocs = docTokensList.length;
  const docFreq = new Map();

  for (const { tokens } of docTokensList) {
    const uniqueTerms = new Set(tokens);
    for (const term of uniqueTerms) {
      docFreq.set(term, (docFreq.get(term) || 0) + 1);
    }
  }

  const idf = new Map();
  for (const [term, df] of docFreq.entries()) {
    idf.set(term, Math.log((totalDocs + 1) / (df + 1)) + 1);
  }
  const defaultIdf = Math.log((totalDocs + 1) / 1) + 1;

  const indexedDocs = docTokensList.map(({ doc, tokens }) => {
    const tf = computeTermFrequencies(tokens);
    const vector = new Map();

    for (const [term, tfValue] of tf.entries()) {
      vector.set(term, tfValue * idf.get(term));
    }

    return {
      doc,
      vector,
      norm: computeVectorNorm(vector),
    };
  });

  return { idf, defaultIdf, indexedDocs };
}

function extractSnippet(content, queryTokenSet, maxLength = 160) {
  const sentences = content
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length === 0) {
    return '';
  }

  let bestSentence = sentences[0];
  let bestMatches = -1;

  for (const sentence of sentences) {
    const sentenceTokens = tokenize(sentence);
    let matches = 0;
    for (const token of sentenceTokens) {
      if (queryTokenSet.has(token)) {
        matches += 1;
      }
    }
    if (matches > bestMatches) {
      bestMatches = matches;
      bestSentence = sentence;
    }
  }

  if (bestSentence.length <= maxLength) {
    return bestSentence;
  }

  const truncated = bestSentence.slice(0, maxLength);
  const lastSpace = truncated.lastIndexOf(' ');
  return `${(lastSpace > 0 ? truncated.slice(0, lastSpace) : truncated).trim()}...`;
}

const searchIndex = buildIndex(knowledgeBase);

export function searchKnowledgeBase(query, topK = 3, threshold = 0.25) {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) {
    return [];
  }

  const queryTf = computeTermFrequencies(queryTokens);
  const queryVector = new Map();
  for (const [term, tfValue] of queryTf.entries()) {
    const weight = searchIndex.idf.get(term) ?? searchIndex.defaultIdf;
    queryVector.set(term, tfValue * weight);
  }
  const queryNorm = computeVectorNorm(queryVector);
  const queryTokenSet = new Set(queryTokens);

  const scored = [];
  for (const { doc, vector, norm } of searchIndex.indexedDocs) {
    const rawScore = cosineSimilarity(queryVector, queryNorm, vector, norm);
    if (rawScore >= threshold) {
      scored.push({
        docId: doc.docId,
        title: doc.title,
        score: Math.round(rawScore * 100) / 100,
        snippet: extractSnippet(doc.content, queryTokenSet),
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.docId.localeCompare(b.docId));
  return scored.slice(0, topK);
}
