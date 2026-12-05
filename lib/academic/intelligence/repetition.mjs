const meanings = new Map(Object.entries({
  compute:"calculate", determine:"calculate", ascertain:"calculate", computation:"calculate", calculation:"calculate",
  machinery:"equipment", machine:"equipment", purchased:"purchase", bought:"purchase", acquired:"purchase",
  acquiredcost:"cost", costing:"cost", amounted:"amount", yearly:"annual", annually:"annual",
  organisation:"company", enterprise:"company", company:"company", evaluate:"assess", quantify:"calculate",
  write:"prepare", draft:"prepare", explain:"describe", discuss:"describe", residual:"salvage",
}));
const stopWords = new Set(["a","an","the","is","was","of","for","with","and","to","on","from","in","its","at","by","as"]);
const numbersPattern = /[+-]?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?(?:%|\/\d{1,4})?/g;
const provisionsPattern = /\b(?:section|sec\.?|rule|regulation|article|schedule|paragraph|ind\s*as|as)\s+\d+[a-z]?(?:\s*\([\da-z]+\))*/gi;
const directives = /\b(?:calculate|compute|determine|ascertain|quantify|prepare|write|draft|explain|discuss|describe|identify|list|state|compare|justify|analyse|analyze|assess|evaluate|recommend|reconcile|rectify|record)\b/g;
const polarity = /\b(?:not|except|excluding|without|incorrect|false|unless)\b/g;
const letters = /[\p{L}\p{N}]+/gu;
const normalized = value => value.normalize("NFC").toLowerCase().replace(/\s+/g," ").trim();

const vectors = (value, semantic = false) => {
  const result = new Map();
  for (const word of value.match(letters) ?? []) {
    if (stopWords.has(word)) continue;
    const token = semantic ? meanings.get(word) ?? word : word;
    result.set(token,(result.get(token) ?? 0)+1);
  }
  return result;
};

function cosine(a,b) {
  let dot=0, first=0, second=0;
  for (const [key,value] of a) {
    dot+=value*(b.get(key)??0);
    first+=value*value;
  }
  for (const value of b.values()) second+=value*value;
  return first && second ? dot/Math.sqrt(first*second) : 0;
}

function searchableText(value) {
  if (typeof value === "string") return value;
  return value.text ?? value.latex ?? value.alt ?? value.runs?.map(run=>searchableText(run)).join("") ?? "";
}

function content(blocks) {
  return blocks.flatMap(block => block.rows?.flat().map(searchableText) ?? [searchableText(block)]).join(" ");
}

function describe(question) {
  const nodes = [];
  const chunks = [];
  function walk(parts, depth) {
    for (const part of parts) {
      nodes.push([depth,part.format,Boolean(part.choiceGroup),part.options.length,part.blocks.map(x=>x.type),Boolean(part.scenario)]);
      if (part.scenario) chunks.push(content(part.scenario));
      chunks.push(content(part.blocks),...part.options.map(option=>content(option.blocks)));
      walk(part.children,depth+1);
    }
  }
  walk(question.parts,0);
  const text=normalized(chunks.join("\n"));
  const provisions=[...text.matchAll(provisionsPattern)].map(match=>match[0].replace(/\s+/g,""));
  const numeric=[...text.matchAll(numbersPattern)].map(match=>match[0].replaceAll(",",""));
  return {
    text, semantic: vectors(text,true), lexical:vectors(text), masked:vectors(text.replace(numbersPattern," num "),true),
    numeric, provisions, directives: (text.match(directives) ?? []).map(word=>meanings.get(word) ?? word),
    polarity: text.match(polarity) ?? [], shape:JSON.stringify(nodes),
    concepts:new Set(question.academicLinks.map(link=>link.nodeId)),
  };
}

function sameList(a,b) {
  return JSON.stringify(a)===JSON.stringify(b);
}

/** Candidate generator. Exact matches use the bank's complete substantive fingerprint. */
export function classifyPair(left,right,rule) {
  const a=describe(left), b=describe(right);
  const semantic=Math.min(1,cosine(a.semantic,b.semantic)), lexical=Math.min(1,cosine(a.lexical,b.lexical));
  const masked=Math.min(1,cosine(a.masked,b.masked));
  const sharedConcepts=[...a.concepts].filter(id=>b.concepts.has(id)).sort();
  const numberChanged=!sameList(a.numeric,b.numeric);
  const provisionChanged=!sameList(a.provisions,b.provisions);
  const directiveChanged=!sameList(a.directives,b.directives)||!sameList(a.polarity,b.polarity);
  const structureChanged=a.shape!==b.shape||directiveChanged;
  const evidence={lexical,semantic,masked,sharedConcepts,numberChanged,provisionChanged,structureChanged,directiveChanged,
    numbers:{left:a.numeric,right:b.numeric},provisions:{left:a.provisions,right:b.provisions}};
  const result=(kind,strength,reason)=>({kind,confidence:Math.round(strength*100),evidence:{...evidence,reason}});
  if (left.fingerprint && left.fingerprint===right.fingerprint) return result("exact_repeat",1,"identical-substantive-bank-fingerprint");
  if ((provisionChanged||structureChanged) && semantic>=rule.variant) {
    return result("structural_variant",semantic,"similar-content-with-changed-structure-or-provision");
  }
  if (numberChanged && !provisionChanged && !structureChanged && masked>=rule.variant) {
    return result("numeric_variant",masked,"similar-number-masked-content-with-different-values");
  }
  if (!numberChanged && !provisionChanged && !structureChanged && semantic>=rule.reworded) {
    return result("reworded_repeat",semantic,"similar-semantic-terms-and-unchanged-number-and-provision-signatures");
  }
  if (sharedConcepts.length || semantic>=rule.concept) return result("concept_related",Math.max(semantic,sharedConcepts.length?0.5:0),"shared-taxonomy-or-semantic-terms");
  return null;
}
