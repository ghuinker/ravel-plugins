export type Unit = "count" | "usd" | "percent";
export type Status = "problem" | "off" | "matched" | "unchecked";
export type By = "claude" | "person";
export type How = "list" | "report" | "query";

/** Reads another number through its own value(), so a rule sees what the page shows. */
export type Lookup = (key: string, from: string, to: string) => number | undefined;

/** Returns a sentence when the numbers break the rule. `key` is the metric being checked. */
export type Rule = ((from: string, to: string, lookup: Lookup, key: string, yesterday: string) => string | undefined) & { label?: string };

export type Metric = {
  key: string;
  label: string;
  source: string;
  definition: string;
  unit: Unit;
  tolerance?: number;
  value: (from: string, to: string) => number | undefined;
  rules?: Rule[];
  typedIn?: (from: string, to: string) => boolean;
  uses?: string[];
};

/** What an app's checks file exports. */
export type ChecksFile = { metrics?: Metric[]; stored?: () => string[] };

export type LoadedMetric = Metric & { app: string };
export type Loaded = { app: string; metrics: Metric[]; stored: string[] };

export type Total = {
  id: string;
  metric: string;
  from: string;
  to: string;
  value: number;
  by: By;
  name: string;
  how: How;
  note: string;
  at: number;
};

export type TotalRow = { metric: string; from: string; to: string; value: number; how: How; note?: string };
export type Who = { by: By; name?: string };

/** The page's value minus the source's total, for one period. `page` is undefined when the page has no number there. */
export type Gap = {
  from: string;
  to: string;
  total: number;
  page: number | undefined;
  gap: number | undefined;
  ok: boolean;
  by: By;
  name: string;
  how: How;
  note: string;
  at: number;
  other?: Total;
};

export type Mark = {
  key: string;
  label: string;
  unit: Unit;
  from: string;
  to: string;
  status: Status;
  /** Why an unchecked number is unchecked. */
  reason?: string;
  problems: string[];
  /** One per problem: "error", "disagree", "uses" or "rule:<label>". */
  problemKinds: string[];
  /** Finished months in the range that still have no total. */
  missing: { from: string; to: string }[];
  /** Notes from the numbers this one uses. */
  inherited: string[];
  /** The label of the worst number this one uses, when that is the only reason it is not matched. */
  inheritedFrom?: string;
  /** True when the only trouble is what the numbers it uses have, so it has none of its own. */
  inheritedOnly: boolean;
  value: number | undefined;
  gaps: Gap[];
  /** The last date every recorded total agrees through, for a matched number. */
  through?: string;
  typedIn: boolean;
  approved: boolean;
  definition: string;
  source: string;
  tolerance: number;
  rules: { label: string; problem?: string }[];
  uses: { key: string; label: string; status: Status; through?: string; stopped?: boolean }[];
  /** The text a screen reader gets, such as "SQLs: off by 110". */
  name: string;
};
