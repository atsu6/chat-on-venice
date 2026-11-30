/** Recorded model labels and legacy input admission; no picker or user-selection state. */
import { t } from './i18n.js';
import type { ChatModelCatalog } from '../shared/chat-models.js';
import { chatModelDisplayLabel, resolveChatModel } from '../shared/chat-models.js';
import type { Config } from '../shared/types.js';
import type { ReasoningEffort } from '../shared/session.js';
import { run } from './dom.js';

let catalog: ChatModelCatalog = { state: 'unknown', requestedAt: null, observedAt: null, models: [] };
let generation = 0, subscribed = false;
let onPaint: (() => void) | undefined;
let discovery: Promise<void> | null = null;
const waiters = new Set<() => void>();
type Observation = { model: string; reasoningEffort?: ReasoningEffort; observedAt: number };
let context: { scope: string | null; observation: Observation | null } | null = null;
let defaults = { model: '', reasoningEffort: '' };
let selection = { model: '', reasoningEffort: '' };
const efforts = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra', 'pro'] as const;
const effortNames: Record<ReasoningEffort, string> = { none: 'Instant', minimal: 'Minimal', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra high', max: 'Max', ultra: 'Ultra', pro: 'Pro' };
type SendModel = { model: string | null; reasoningEffort: ReasoningEffort | null };
const automatic = (): SendModel => ({ model: null, reasoningEffort: null });
const models = () => catalog.models.map(model => ({ ...model, efforts: efforts.filter(effort => model.efforts.includes(effort)) })).filter(model => model.efforts.length);

export function chatModelName(model: string, reasoningEffort: string | undefined): string {
  const label = resolveChatModel(catalog.models, model)?.label ?? model;
  const effort = effortNames[reasoningEffort as ReasoningEffort];
  return reasoningEffort ? chatModelDisplayLabel(label, reasoningEffort as ReasoningEffort, effort ? t(effort) : reasoningEffort) : label;
}

/** Retain saved identities, including an unavailable effort; never substitute a valid-looking pair. */
function projectPair(model = selection.model, reasoningEffort = selection.reasoningEffort): void {
  const choices = models();
  model = resolveChatModel(catalog.models, model)?.id ?? model;
  if (choices.length && !model) {
    model = (choices.find(row => /^gpt[ -]?6$/i.test(row.label) && row.efforts.includes('high')) ?? choices[0]!).id;
    reasoningEffort = '';
  }
  const supported = choices.find(row => row.id === model)?.efforts;
  if (supported && !reasoningEffort) reasoningEffort = supported.includes('high') ? 'high' : supported[0] ?? '';
  selection = { model, reasoningEffort };
}
function projectContext(): void {
  if (!context) return;
  if (context.scope === null) projectPair(defaults.model, defaults.reasoningEffort);
  else projectPair(context.observation?.model ?? 'not-observed', context.observation?.reasoningEffort ?? 'not-observed');
}
function publish(): void { onPaint?.(); for (const waiter of waiters) waiter(); }
function accept(value: ChatModelCatalog): void { catalog = value; projectPair(); projectContext(); publish(); }
export function applyComposerSessionModel(scope: string | null, observation: Observation | null): void {
  if (!context || context.scope !== scope) context = { scope, observation };
  else if (observation && (!context.observation || observation.observedAt >= context.observation.observedAt)) context.observation = observation;
  projectContext(); publish();
}
export function confirmedComposerModel(): { model: string; reasoningEffort: ReasoningEffort } | null {
  const confirmed = models().find(row => row.id === selection.model)?.efforts.find(effort => effort === selection.reasoningEffort);
  return confirmed ? { model: selection.model, reasoningEffort: confirmed } : null;
}
function automaticApplies(): boolean { return !catalog.models.length && (context?.scope !== null && context !== null || !defaults.model); }
export function composerSendModel(): SendModel | null { return confirmedComposerModel() ?? (automaticApplies() ? automatic() : null); }
function discoverModels(): Promise<void> {
  if (discovery) return discovery;
  const requested = ++generation;
  catalog = { ...catalog, state: 'pending', requestedAt: Date.now(), error: undefined }; publish();
  const work = (async () => {
    const result = await run(window.api.requestChatModels()).catch(() => null);
    if (requested !== generation) return;
    accept(result ?? { ...catalog, state: 'unavailable', error: t('Model discovery could not start.') });
  })();
  discovery = work.finally(() => { discovery = null; }); return discovery;
}
/** Durable retries still require confirmation, including a fresh catalog after model rejection. */
export async function ensureComposerModel(refresh = false): Promise<SendModel | null> {
  if (!refresh && automaticApplies()) return composerSendModel();
  if (!refresh && catalog.models.length && catalog.state !== 'pending') return confirmedComposerModel();
  const ready = new Promise<void>(resolve => {
    const finish = () => { clearTimeout(timer); waiters.delete(check); resolve(); };
    const check = () => { if (catalog.state === 'ready' || catalog.state === 'unavailable') finish(); };
    const timer = setTimeout(finish, 125000); waiters.add(check);
  });
  await discoverModels(); await ready;
  return catalog.state === 'ready' && !catalog.error ? composerSendModel() : automaticApplies() ? automatic() : null;
}
export function applyChatModels(config: Config, _previous?: Config): void {
  defaults = { model: config.ui?.defaultChatModel ?? '', reasoningEffort: config.ui?.defaultChatReasoning ?? '' };
  projectContext();
  if (subscribed && catalog.state !== 'unknown') return;
  const requested = ++generation;
  void window.api.getChatModels().then(result => {
    if (requested !== generation || !result?.ok || !result.data) return;
    accept(result.data);
  });
}
export function initChatModels(callback?: () => void): void {
  onPaint = callback;
  if (window.api.onChatModelsChanged) {
    subscribed = true;
    window.api.onChatModelsChanged(value => { ++generation; accept(value); });
  }
}
