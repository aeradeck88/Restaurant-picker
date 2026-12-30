import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, Platform, Pressable, Share, Switch, TextInput, View } from 'react-native';

import { BudgetPicker } from '@/components/budget-picker';
import { DateTicket, type TicketRef } from '@/components/date-ticket';
import { planTitle, sharePlan } from '@/components/plan-summary';
import { Mo } from '@/components/mo';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, Empty, Row, Screen, Section, Segmented, Title } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { activityInfo, RULE_OUTS } from '@/lib/activities';
import { logVisit } from '@/lib/api';
import { setInviteDraft } from '@/lib/draft';
import { myGroups, startPlanSession, type Group } from '@/lib/groups';
import { remindToRate } from '@/lib/notify';
import { cuisineLabel, mainCuisine } from '@/lib/cuisines';
import { remember } from '@/lib/place-cache';
import { formatTime, planDate, planText, type Order, type Plan, type Step } from '@/lib/planner';
import type { RuleOut } from '@/lib/types';
import { useData } from '@/providers/data';

const HOURS = [12, 17, 18, 19, 20];
const DAY_MS = 86_400_000;

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Today, tomorrow, then the next Friday and Saturday if they aren't already listed. */
function dayOptions(now: Date) {
  const today = startOfDay(now);
  const opts = [
    { label: 'Today', date: today },
    { label: 'Tomorrow', date: new Date(today.getTime() + DAY_MS) },
  ];
  for (const target of [5, 6]) {
    const ahead = (target - today.getDay() + 7) % 7;
    if (ahead >= 2) opts.push({ label: target === 5 ? 'Fri' : 'Sat', date: new Date(today.getTime() + ahead * DAY_MS) });
  }
  return opts;
}

export default function DatePlanner() {
  const t = useTheme();
  const d = useData();
  const now = useMemo(() => new Date(), []);
  const days = useMemo(() => dayOptions(now), [now]);

  const [day, setDay] = useState(0);
  const [minutes, setMinutes] = useState(19 * 60); // 7:00 PM
  const [order, setOrder] = useState<Order>('dinner-first');
  const [preferNew, setPreferNew] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wantPlan, setWantPlan] = useState<null | 'new' | 'dinner' | 'activity'>(null);
  const [logging, setLogging] = useState(false);
  const seen = useRef(new Set<string>());
  const ticketRef = useRef<TicketRef>(null);
  const [groups, setGroups] = useState<Group[] | null>(null);

  const start = useMemo(() => {
    const s = new Date(days[day].date.getTime() + minutes * 60_000);
    // "now"-ish: never plan in the past
    return s < now ? new Date(Math.ceil(now.getTime() / (15 * 60_000)) * 15 * 60_000) : s;
  }, [days, day, minutes, now]);

  const needFood = !d.results.length || d.searchedKey.food !== d.locationKey;
  const needFun = !d.funResults.length || d.searchedKey.fun !== d.locationKey;
  const busy = d.searching.food || d.searching.fun;

  async function makePlan(what: 'new' | 'dinner' | 'activity') {
    Keyboard.dismiss();
    setError(null);
    if (what === 'new') setPlan(null);
    if (needFood || needFun) {
      await Promise.all([needFood ? d.runSearch() : null, needFun ? d.runFunSearch() : null]);
    }
    setWantPlan(what); // computed in the effect below once fresh results are in state
  }

  useEffect(() => {
    if (!wantPlan || busy) return;
    const what = wantPlan;
    setWantPlan(null);
    const searchErr = d.searchError.food || d.searchError.fun;
    if (searchErr) {
      setError(searchErr);
      return;
    }
    if (what === 'new') seen.current = new Set();
    if (plan) {
      seen.current.add(`${plan.dinner.id}|${plan.activity.id}`);
      if (what !== 'activity') seen.current.add(plan.dinner.id);
      if (what !== 'dinner') seen.current.add(plan.activity.id);
    }
    const res = planDate({
      food: d.filtered,
      fun: d.funFiltered,
      history: d.history,
      start,
      party: d.party,
      order,
      preferNew,
      seen: seen.current,
      lock: plan && what === 'dinner' ? { activity: plan.activity } : plan && what === 'activity' ? { dinner: plan.dinner } : undefined,
    });
    if (res.plan) {
      remember(res.plan.dinner, res.plan.activity);
      setPlan(res.plan);
      if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      setError(res.error ?? 'Couldn’t build a plan.');
      if (what === 'new') setPlan(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantPlan, busy]);

  async function doIt() {
    if (!plan) return;
    setLogging(true);
    try {
      await logVisit(plan.dinner, null, 'food');
      await logVisit(plan.activity, null, 'fun');
      await d.refreshHistory();
      remindToRate([plan.dinner, plan.activity], plan.steps[1].end).catch(() => {});
      Alert.alert('Have fun!', 'Both stops are in your history. Mo will ask how it went the next morning.');
    } catch (e) {
      Alert.alert('Could not log it', String(e));
    } finally {
      setLogging(false);
    }
  }

  async function shareTicket() {
    if (!plan) return;
    try {
      if (!ticketRef.current || !(await Sharing.isAvailableAsync())) throw new Error('no sharing');
      const uri = await captureRef(ticketRef, { format: 'png', quality: 1 });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your date' });
    } catch {
      Share.share({ message: planText(plan, d.party) });
    }
  }

  function inviteFriends() {
    if (!plan) return;
    const shared = sharePlan(plan, d.party);
    setInviteDraft({ kind: 'plan', title: `Date night: ${planTitle(shared)}`.slice(0, 60), payload: { plan: shared }, startsAt: plan.steps[0].start });
    router.push('/invite-new');
  }

  async function sendToGroup(g: Group) {
    if (!plan) return;
    try {
      await startPlanSession(g.id, sharePlan(plan, d.party));
      setGroups(null);
      router.push({ pathname: '/group/[id]', params: { id: g.id } });
    } catch (e) {
      Alert.alert('Could not send', String(e));
    }
  }

  const toggleRule = (r: RuleOut) =>
    d.setFunFilters({
      ...d.funFilters,
      ruleOut: d.funFilters.ruleOut.includes(r) ? d.funFilters.ruleOut.filter((x) => x !== r) : [...d.funFilters.ruleOut, r],
    });

  return (
    <Screen>
      <Title sub="Dinner plus something fun, close together and inside your budget.">Date night</Title>

      <Section title="Where">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderColor: t.border, backgroundColor: t.backgroundElement, borderRadius: 14, paddingHorizontal: Spacing.three }}>
          <Ionicons name="location" size={18} color={t.textSecondary} />
          <TextInput
            style={{ flex: 1, paddingVertical: 12, fontSize: 16, color: t.text }}
            placeholder="Near me, or type a city / neighborhood"
            placeholderTextColor={t.textSecondary}
            value={d.area}
            onChangeText={d.setArea}
          />
        </View>
        <Row wrap gap={6}>
          {[3, 5, 10, 25].map((m) => (
            <Chip key={m} label={`${m} mi`} selected={d.radiusMiles === m} onPress={() => d.setRadiusMiles(m)} />
          ))}
        </Row>
      </Section>

      <Section title="When">
        <Row wrap gap={6}>
          {days.map((o, i) => (
            <Chip key={o.label} label={o.label} selected={day === i} onPress={() => setDay(i)} />
          ))}
        </Row>
        <Row wrap gap={6}>
          {HOURS.map((h) => (
            <Chip key={h} label={h === 12 ? 'Noon' : `${h - 12} PM`} selected={minutes === h * 60} onPress={() => setMinutes(h * 60)} />
          ))}
        </Row>
        <Row>
          <Pressable onPress={() => setMinutes((m) => Math.max(m - 30, 0))} hitSlop={8} accessibilityLabel="30 minutes earlier">
            <Ionicons name="remove-circle-outline" size={28} color={t.accentInk} />
          </Pressable>
          <ThemedText type="smallBold" style={{ fontSize: 18, flex: 1, textAlign: 'center' }}>
            Start {days[day].label === 'Today' ? 'today' : days[day].label.toLowerCase()} at {formatTime(start)}
          </ThemedText>
          <Pressable onPress={() => setMinutes((m) => Math.min(m + 30, 23 * 60 + 30))} hitSlop={8} accessibilityLabel="30 minutes later">
            <Ionicons name="add-circle-outline" size={28} color={t.accentInk} />
          </Pressable>
        </Row>
        <Segmented
          value={order}
          onChange={setOrder}
          options={[
            { value: 'dinner-first', label: 'Dinner first', icon: 'restaurant' },
            { value: 'activity-first', label: 'Fun first', icon: 'sparkles' },
          ]}
        />
      </Section>

      <Section title="Who & budget">
        <BudgetPicker value={d.party} onChange={d.setParty} />
      </Section>

      <Section title="Keep it" right={<Chip label="More filters" icon="options" onPress={() => router.push({ pathname: '/filters', params: { kind: 'fun' } })} />}>
        <Row wrap gap={6}>
          <Chip label="Either" selected={d.funFilters.setting === 'any'} onPress={() => d.setFunFilters({ ...d.funFilters, setting: 'any' })} />
          <Chip label="Indoor only" icon="home" selected={d.funFilters.setting === 'indoor'} onPress={() => d.setFunFilters({ ...d.funFilters, setting: 'indoor' })} />
          <Chip label="Outdoor" icon="sunny" selected={d.funFilters.setting === 'outdoor'} onPress={() => d.setFunFilters({ ...d.funFilters, setting: 'outdoor' })} />
        </Row>
        <Row wrap gap={6}>
          {RULE_OUTS.map((r) => (
            <Chip key={r.id} label={r.label} icon="close-circle" selected={d.funFilters.ruleOut.includes(r.id)} onPress={() => toggleRule(r.id)} />
          ))}
        </Row>
        <Row>
          <ThemedText style={{ flex: 1 }}>Somewhere we haven’t been</ThemedText>
          <Switch value={preferNew} onValueChange={setPreferNew} trackColor={{ true: t.accent, false: t.backgroundSelected }} />
        </Row>
        <ThemedText type="small" themeColor="textSecondary">
          Restaurants follow your Food filters (cuisine, dietary). Edit them on Explore.
        </ThemedText>
      </Section>

      <Button label={plan ? 'Plan a different date' : 'Plan our date'} icon="heart" onPress={() => makePlan('new')} loading={busy || wantPlan !== null} />

      {error ? <Empty mo={/open/i.test(error) ? 'sleeping' : 'shrugging'} title={/open/i.test(error) ? `${error} Even Mo’s asleep.` : error} /> : null}

      {plan ? (
        <>
        <Card style={{ borderColor: t.accent, borderWidth: 2, gap: Spacing.three }}>
          <Mo pose="tickets" size={110} motion="pop" decorative />
          <ThemedText type="small" style={{ color: t.accentInk, fontWeight: '700' }}>
            {plan.reason}
          </ThemedText>

          <StepRow step={plan.steps[0]} onShuffle={() => makePlan(plan.steps[0].role)} />
          <Row gap={6}>
            <Ionicons name={plan.miles != null && plan.miles < 0.2 ? 'walk-outline' : 'car-outline'} size={16} color={t.textSecondary} />
            <ThemedText type="small" themeColor="textSecondary">
              {plan.miles != null && plan.miles < 0.2 ? 'Walk next door' : `${plan.miles != null ? `${plan.miles.toFixed(1)} mi, ` : ''}~${plan.travelMin} min to get there`}
            </ThemedText>
          </Row>
          <StepRow step={plan.steps[1]} onShuffle={() => makePlan(plan.steps[1].role)} />

          <View style={{ height: 1, backgroundColor: t.border }} />
          <Row>
            <ThemedText style={{ flex: 1 }}>
              {plan.costKnown ? '' : 'About '}${Math.round(plan.total)} for {d.party.people}
              {d.party.budget != null ? ` · $${Math.max(0, Math.round(d.party.budget - plan.total))} to spare` : ''}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              home by ~{formatTime(plan.steps[1].end)}
            </ThemedText>
          </Row>

          <Button label="We’re doing it" icon="checkmark-circle" onPress={doIt} loading={logging} />
          <Row>
            <Button label="Invite friends" icon="person-add" variant="secondary" style={{ flex: 1 }} onPress={inviteFriends} />
            <Button
              label="Send to group"
              icon="people"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => (groups ? setGroups(null) : myGroups().then(setGroups).catch(() => setGroups([])))}
            />
          </Row>
          {groups ? (
            groups.length ? (
              <Row wrap gap={6}>
                {groups.map((g) => (
                  <Chip key={g.id} label={g.name} icon="send" onPress={() => sendToGroup(g)} />
                ))}
              </Row>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                No groups yet. Make one on the Friends tab.
              </ThemedText>
            )
          ) : null}
          <Row>
            <Button label="Share ticket" icon="share-outline" variant="secondary" style={{ flex: 1 }} onPress={shareTicket} />
            <Button label="New plan" icon="refresh" variant="secondary" style={{ flex: 1 }} onPress={() => makePlan('new')} />
          </Row>
        </Card>
        <DateTicket ref={ticketRef} plan={plan} party={d.party} />
        </>
      ) : !error && !busy ? (
        <Empty mo="tickets" title="Ready when you are" body="Pick a time and budget, then tap Plan our date. It searches food and fun for you." />
      ) : null}
    </Screen>
  );
}

function StepRow({ step, onShuffle }: { step: Step; onShuffle: () => void }) {
  const t = useTheme();
  const p = step.place;
  const what = step.role === 'dinner' ? cuisineLabel(mainCuisine(p.types, p.primaryType)) : activityInfo(p).label;
  return (
    <Row gap={Spacing.three}>
      <View style={{ width: 64 }}>
        <ThemedText type="smallBold">{formatTime(step.start)}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {step.role === 'dinner' ? 'Dinner' : 'Fun'}
        </ThemedText>
      </View>
      <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/place/[id]', params: { id: p.id, kind: step.role === 'dinner' ? 'food' : 'fun' } })}>
        <ThemedText type="smallBold" style={{ fontSize: 17 }} numberOfLines={1}>
          {p.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {[what, step.perPerson ? `~$${step.perPerson}/person` : 'Free', p.rating ? `${p.rating.toFixed(1)}★` : null, step.hoursKnown ? null : 'hours unknown']
            .filter(Boolean)
            .join(' · ')}
        </ThemedText>
      </Pressable>
      <Pressable hitSlop={8} onPress={() => p.mapsUrl && Linking.openURL(p.mapsUrl)} accessibilityLabel={`Directions to ${p.name}`}>
        <Ionicons name="navigate-outline" size={22} color={t.accentInk} />
      </Pressable>
      <Pressable hitSlop={8} onPress={onShuffle} accessibilityLabel={`Swap the ${step.role === 'dinner' ? 'restaurant' : 'activity'}`}>
        <Ionicons name="shuffle" size={22} color={t.accentInk} />
      </Pressable>
    </Row>
  );
}
