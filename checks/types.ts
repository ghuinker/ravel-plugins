/** Money is "money" when the site stores whole cents and "dollars" when it stores dollars with decimals: pick what `value` returns. */
export type Unit = "count" | "money" | "dollars" | "percent";
export type Status = "problem" | "off" | "matched" | "unchecked";
export type By = "claude" | "person";
export type How = "list" | "report" | "query";

export type RuleContext = {
  key: string;
  unit: Unit;
  yesterday: string;
  value(key: string, from: string, to: string): number | undefined;
  unitOf(key: string): Unit;
  label(key: string): string;
  /** The folder of the app a number is listed in. */
  app(key: string): string;
};

/** A problem the owner settles: data that hasn't arrived, or two places that disagree. A plain sentence is Claude's to fix. */
export type Finding = { text: string; kind?: "late" | "differ" };

/** Returns a sentence, or findings, when the numbers of from..to break the rule. `to` is never later than yesterday. */
export type Rule = ((from: string, to: string, on: RuleContext) => string | Finding[] | undefined) & { label?: string };

export type Metric = {
  key: string;
  label: string;
  source: string;
  definition: string;
  unit: Unit;
  /** How far from the source's total still matches, in the value's unit. Defaults to one dollar for money, 0 for the rest. */
  tolerance?: number;
  /** The same function the page uses, in `unit`; undefined when the page has no number, such as a snapshot outside its own dates. */
  value: (from: string, to: string) => number | undefined;
  rules?: Rule[];
  /** True while the page shows numbers typed in by hand. */
  typedIn?: (from: string, to: string) => boolean;
  /** Keys of the numbers this one is calculated from. */
  uses?: string[];
};

/** What an app's checks file exports. */
export type ChecksFile = { metrics?: Metric[] };

export type LoadedMetric = Metric & { app: string };
export type Loaded = { app: string; metrics: Metric[] };

/** `value` is in the metric's unit: cents for money, dollars for dollars. */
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

/** A total as it is sent in: money in dollars, whichever unit the number uses. */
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
  /** One per problem. "error" and "rule:<label>" are calculation problems; "disagree", "differ" and "late" are the owner's to settle. */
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
  uses: { key: string; label: string; status: Status; through?: string; stopped?: boolean; waiting?: boolean }[];
  /** The text a screen reader gets, such as "SQLs: off by 110". */
  name: string;
};
