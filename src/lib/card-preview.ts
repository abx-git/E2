import { cardWebLinkLines } from "@/lib/card-web-links";
import { isCloudElementType, type ElementType, type StormElement } from "@/types/storm-element";

export const ON_CARD_DISPLAY_FIELDS = [
  { key: "showTypeOnCard", label: "Kartentyp" },
  { key: "showDescriptionOnCard", label: "Beschreibung" },
  { key: "showAttributesOnCard", label: "Attribute" },
  { key: "showMethodsOnCard", label: "Methoden" },
  { key: "showWebLinksOnCard", label: "Web-Links" },
] as const;

export type OnCardDisplayKey = (typeof ON_CARD_DISPLAY_FIELDS)[number]["key"];

/** Types with dedicated attribute/criteria editors that appear on the sticky. */
const ATTRIBUTE_CARD_TYPES = new Set<ElementType>([
  "aggregate",
  "entity",
  "valueObject",
  "repository",
  "factory",
  "rule",
  "example",
  "userStory",
  "release",
  "slice",
  "processActivity",
  "processGateway",
  "processStart",
  "processEnd",
  "dataEntity",
  "dataAssociation",
  "c4Container",
  "c4Component",
  "archComponent",
]);

/** Types with methods / operations / invariants editors. */
const METHOD_CARD_TYPES = new Set<ElementType>([
  "aggregate",
  "entity",
  "domainService",
  "repository",
  "factory",
]);

export function typeHasOnCardAttributes(type: ElementType): boolean {
  return ATTRIBUTE_CARD_TYPES.has(type) || isCloudElementType(type);
}

export function typeHasOnCardMethods(type: ElementType): boolean {
  return METHOD_CARD_TYPES.has(type);
}

/** Type caption on the card defaults to on; `showTypeOnCard: false` hides it. */
export function cardShowsTypeCaption(el: StormElement): boolean {
  return el.metadata?.showTypeOnCard !== false;
}

/** Description is on the card by default; `showDescriptionOnCard: false` hides it. */
export function cardShowsDescription(el: StormElement): boolean {
  if (!el.description?.trim()) return false;
  return el.metadata?.showDescriptionOnCard !== false;
}

/** Checkbox/menu state for an on-card field (description defaults to on). */
export function isOnCardFieldEnabled(el: StormElement, key: OnCardDisplayKey): boolean {
  if (key === "showTypeOnCard") {
    return el.metadata?.showTypeOnCard !== false;
  }
  if (key === "showDescriptionOnCard") {
    return el.metadata?.showDescriptionOnCard !== false;
  }
  return Boolean(el.metadata?.[key]);
}

export function cardShowsDetails(el: StormElement): boolean {
  const m = el.metadata;
  return Boolean(
    cardShowsDescription(el) ||
      m?.showAttributesOnCard ||
      m?.showMethodsOnCard ||
      (m?.showWebLinksOnCard && cardWebLinkLines(el).length > 0),
  );
}

/** Display toggles that can actually be filled for this sticky type. */
export function onCardDisplayFieldsForType(
  type: ElementType,
): readonly (typeof ON_CARD_DISPLAY_FIELDS)[number][] {
  return ON_CARD_DISPLAY_FIELDS.filter((field) => {
    if (field.key === "showAttributesOnCard") return typeHasOnCardAttributes(type);
    if (field.key === "showMethodsOnCard") return typeHasOnCardMethods(type);
    return true;
  });
}

/** Lines shown under „Attribute“ on the sticky (type-aware). */
export function cardAttributeLines(
  el: StormElement,
  opts?: { viewNameById?: Record<string, string> },
): string[] {
  const m = el.metadata;
  if (!m) return [];
  const lines: string[] = [];

  if (m.identityFields?.length) {
    lines.push(...m.identityFields.map((f) => `id: ${f}`));
  }
  if (m.attributes?.length) lines.push(...m.attributes);
  if (m.ruleCriteria?.length) lines.push(...m.ruleCriteria);
  if (m.storyAcceptance?.length) lines.push(...m.storyAcceptance);
  if (m.storyPersona?.trim()) lines.push(`Persona: ${m.storyPersona.trim()}`);
  if (m.releaseGoal?.trim()) lines.push(m.releaseGoal.trim());
  if (m.sliceSystems?.length) lines.push(...m.sliceSystems);
  if (m.aggregateRootRef?.trim()) lines.push(`Root: ${m.aggregateRootRef.trim()}`);
  if (m.createsRef?.trim()) lines.push(`→ ${m.createsRef.trim()}`);

  if (m.processRole?.trim()) lines.push(`Rolle: ${m.processRole.trim()}`);
  if (m.processSystem?.trim()) lines.push(`System: ${m.processSystem.trim()}`);
  if (m.processDuration?.trim()) lines.push(`Dauer: ${m.processDuration.trim()}`);
  if (m.processTrigger?.trim()) lines.push(`Trigger: ${m.processTrigger.trim()}`);
  if (m.processResult?.trim()) lines.push(`Ergebnis: ${m.processResult.trim()}`);
  if (m.gatewayKind) {
    lines.push(`Gateway: ${m.gatewayKind.toUpperCase()}`);
  }
  if (m.gatewayConditions?.length) lines.push(...m.gatewayConditions);
  if (m.processInputs?.length) {
    for (const i of m.processInputs) lines.push(`In: ${i}`);
  }
  if (m.processOutputs?.length) {
    for (const o of m.processOutputs) lines.push(`Out: ${o}`);
  }

  if (m.dataTableName?.trim()) lines.push(`Tabelle: ${m.dataTableName.trim()}`);
  if (m.dataUniqueKeys?.length) {
    for (const u of m.dataUniqueKeys) lines.push(`unique: ${u}`);
  }
  if (m.dataCardinality) lines.push(m.dataCardinality);
  if (m.dataLeftEntity?.trim() || m.dataRightEntity?.trim()) {
    lines.push(`${m.dataLeftEntity?.trim() || "?"} — ${m.dataRightEntity?.trim() || "?"}`);
  }

  if (m.c4Technology?.trim()) lines.push(`Tech: ${m.c4Technology.trim()}`);
  if (m.cloudProvider?.trim()) lines.push(`Provider: ${m.cloudProvider.trim()}`);

  const linkKind = m.linkKind ?? "external";
  if (linkKind === "view") {
    const viewId = m.linkViewId?.trim();
    if (viewId) {
      const name = opts?.viewNameById?.[viewId];
      lines.push(name ? `→ ${name}` : "→ Sicht");
    }
  } else if (m.linkUrl?.trim()) {
    lines.push(m.linkUrl.trim());
  }

  const given = m.exampleGiven ?? [];
  const when = m.exampleWhen ?? [];
  const then = m.exampleThen ?? [];
  if (given.length || when.length || then.length) {
    for (const g of given) lines.push(`G: ${g}`);
    for (const w of when) lines.push(`W: ${w}`);
    for (const t of then) lines.push(`T: ${t}`);
  }

  return lines;
}

/** Lines shown under „Methoden“ on the sticky. */
export function cardMethodLines(el: StormElement): string[] {
  const m = el.metadata;
  if (!m) return [];
  const lines: string[] = [];
  if (m.aggregateMethods?.length) lines.push(...m.aggregateMethods);
  if (m.operations?.length) lines.push(...m.operations);
  if (m.aggregateInvariants?.length) {
    lines.push(...m.aggregateInvariants.map((i) => `◇ ${i}`));
  }
  return lines;
}
