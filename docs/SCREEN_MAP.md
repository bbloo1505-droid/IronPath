# IronPath Screen Map

Every screen and major component for version one. Layout breakpoints follow the asset pack: desktop ≥1100px, tablet 720–1099px, mobile &lt;720px.

Visual references: `references/01`–`08` (+ concept board `12`). Functional truth overrides mockup placeholder numbers.

---

## Global chrome

### Desktop navigation
- Fixed top bar (72px): IronPath mark + wordmark left; centred links Dashboard, Workouts, Progress, Scans, Photos, Exercises; sync/PIN status + settings affordance right.
- Active section: electric blue underline.

### Mobile navigation
- Bottom tab bar (68px): Dashboard, Workouts, Progress, Scans, More.
- More opens: Photos, Exercises, History, Export, Settings.
- During active workout: hide primary tabs or demote; sticky rest timer takes bottom priority.

---

## 1. PIN unlock

| | |
|--|--|
| **Purpose** | Gate the app on a new or locked device with a 4–6 digit owner PIN. |
| **Desktop** | Centred unlock card on dark ambient background; brand hero-level; numeric PIN pads or keyboard input; “Remember this device” checkbox. |
| **Mobile** | Full-viewport unlock; large digit targets; same remember option. |
| **Components** | `PinPad`, `BrandLockup`, `RememberDeviceToggle`, `ErrorBanner`. |
| **States** | Idle, entering, verifying, success→redirect, locked-out cooldown (after N failures). |
| **Empty** | N/A (first launch = set PIN flow in Settings bootstrap). |
| **Error** | Wrong PIN; too many attempts; network failure when verifying against server. |
| **Loading** | Subtle verify spinner on submit. |
| **Main actions** | Submit PIN; toggle remember device. |

**First launch variant:** Create PIN + confirm PIN (no account email).

---

## 2. Dashboard

| | |
|--|--|
| **Purpose** | Orient the user: what to train next, body-comp pulse, what improved / needs attention. |
| **Desktop** | 12-col grid, ~4/5/3 rhythm: Next Workout hero; body-comp mini chart; Top Improvements; Latest Scan; Recent PRs; Needs Attention; Workout Sequence strip; conditional sync banner. |
| **Mobile** | Single column: Next Workout → Start CTA → sequence chips → body-comp snapshot → improvements → attention → PRs → reminders. |
| **Components** | `NextWorkoutCard`, `StartWorkoutButton`, `SequenceStrip`, `BodyCompMiniChart`, `LatestScanCard`, `ImprovementList`, `AttentionList`, `RecentPrList`, `WeighInReminder`, `PhotoReminder`, `SyncStatusChip`. |
| **States** | Loaded; partial data; offline with pending mutations. |
| **Empty** | No sessions yet → CTA to start first workout; no scans → CTA to import scan. |
| **Error** | Failed remote fetch with local cache fallback message. |
| **Loading** | Skeleton cards matching layout. |
| **Main actions** | Start workout; open sequence/program; open scan; log weigh-in; open photos. |

**Do not include:** calories, social, dense promo stacks.

---

## 3. Readiness check-in

| | |
|--|--|
| **Purpose** | Capture sleep/energy/soreness/stress (1–5) + optional note before a session. |
| **Desktop** | Modal or dedicated route with four rating controls in a row; note field; Continue / Skip check-in. |
| **Mobile** | Full-screen step; large 1–5 controls; Continue primary. |
| **Components** | `ReadinessScale` ×4, `OptionalNote`, `PrimaryButton`, `TextButton`. |
| **States** | Editing; submitting; attached to session. |
| **Empty** | Defaults unset until tapped. |
| **Error** | Save failure → still allow start with local readiness. |
| **Loading** | Brief persist indicator. |
| **Main actions** | Save & start; skip check-in (allowed). |

Never blocks training.

---

## 4. Active workout

| | |
|--|--|
| **Purpose** | Log the live session with zero data loss. Highest-priority screen. |
| **Desktop** | Left rail: workout identity, elapsed time, sequence, live stats (exercises/sets/volume — **no calories**). Main: readiness summary chips + collapsible exercise cards. Sticky rest bar footer. |
| **Mobile** | Header (name, progress, menu); scrollable cards; sticky rest timer above bottom safe area. |
| **Components** | `ExerciseCard` (collapsible), `SetRow`, `LoadInput`, `RepInput`, `RirInput`, `CompleteSetButton`, `AddWarmupSet`, `AddWorkingSet`, `AddDropSet`, `SwapExerciseSheet`, `ReorderHandle`, `SkipExercise`, `RestTimerSticky`, `SyncStatusChip`, `FinishWorkoutButton`, `LeaveGuardDialog`. |
| **States** | Active; resting; offline-saving; synced; exercise expanded/collapsed; finishing. |
| **Empty** | Template with planned sets, empty inputs. |
| **Error** | Persist failure (retry queue); swap library load failure. |
| **Loading** | Session hydrate from IndexedDB first. |
| **Main actions** | Complete set; adjust rest; add set types; skip/swap/reorder; finish. |

**Exercise card rules:** current expanded; completed collapsed with summary; upcoming collapsed but expandable.

---

## 5. Workout summary

| | |
|--|--|
| **Purpose** | Immediate post-session feedback and next targets. |
| **Desktop** | Hero (athlete asset optional) + stat grid; improvements; declines; readiness vs performance; muscle groups; recommendation cards; Edit workout / Done. |
| **Mobile** | Trophy/confetti accent; stacked stats; lists; Next Targets card; Done. |
| **Components** | `SummaryHero`, `StatGrid`, `ImprovementList`, `DeclineList`, `ReadinessPerformance`, `MuscleGroupChips`, `RecommendationCard`, `EditSessionLink`. |
| **States** | Fresh complete; recommendations pending approval. |
| **Empty** | Zero working sets edge case → gentle incomplete messaging. |
| **Error** | Derived metrics calc failure → show raw logged sets. |
| **Loading** | Computing PRs/recs skeleton. |
| **Main actions** | Approve/dismiss recommendations; edit workout; return to dashboard. |

No Share button in v1.

---

## 6. Workout history

| | |
|--|--|
| **Purpose** | Browse past sessions; open detail; jump to editor. |
| **Desktop** | Filterable list/table (date, template, volume, duration); detail pane or route. |
| **Mobile** | Searchable list cards. |
| **Components** | `SessionList`, `SessionFilters`, `SessionListItem`. |
| **States** | Loaded; filtered; empty history. |
| **Empty** | “No workouts yet” + Start CTA. |
| **Error** | Fetch error + retry. |
| **Loading** | List skeletons. |
| **Main actions** | Open session; edit; delete (soft). |

---

## 7. Completed workout editor

| | |
|--|--|
| **Purpose** | Correct historical sets/exercises; recompute PRs, volume, recommendations. |
| **Desktop** | Same set-row patterns as active workout without rest timer; Save / Cancel. |
| **Mobile** | Full-page editor; sticky Save. |
| **Components** | Reuse `ExerciseCard`/`SetRow`; `DirtyFormGuard`. |
| **States** | Pristine; dirty; saving; recomputing. |
| **Empty** | N/A. |
| **Error** | Validation (impossible reps/load); save/recompute failure. |
| **Loading** | Save spinner. |
| **Main actions** | Add/remove sets; change values; save (triggers recompute). |

---

## 8. Program builder

| | |
|--|--|
| **Purpose** | Edit rotation order and workout templates. |
| **Desktop** | Sequence board + selected workout exercise list; drag-reorder desktop. |
| **Mobile** | Sequence list with up/down controls; template drill-in. |
| **Components** | `SequenceBoard`, `TemplateEditor`, `ExercisePicker`, `SubstitutionNote`. |
| **States** | Viewing; editing; dirty. |
| **Empty** | Seeded default always present after onboarding. |
| **Error** | Save conflict. |
| **Loading** | Skeleton. |
| **Main actions** | Reorder; skip next; edit sets/reps/RIR/rest; replace exercise; save. |

---

## 9. Exercise library

| | |
|--|--|
| **Purpose** | Browse/search exercises; add custom. |
| **Desktop** | Search + filter (muscle, equipment) + table/grid. |
| **Mobile** | Search list. |
| **Components** | `ExerciseSearch`, `ExerciseListItem`, `CreateExerciseSheet`. |
| **States** | Loaded; filtered. |
| **Empty** | After seed, library non-empty; custom-only empty filter message. |
| **Error** | Create failure. |
| **Loading** | List skeleton. |
| **Main actions** | Open detail; create custom; use in swap. |

---

## 10. Exercise detail / progress

| | |
|--|--|
| **Purpose** | Deep dive on one exercise: trends, PRs, recommendation. |
| **Desktop** | Picker + metric tabs (weight, reps, e1RM, volume) + chart + PR list + recent sessions + next recommendation. |
| **Mobile** | Stacked; metric dropdown. |
| **Components** | `ExercisePicker`, `MetricTabs`, `ProgressChart`, `PrTable`, `SessionHistoryMini`, `RecommendationCard`. |
| **States** | Insufficient data; trending; plateau. |
| **Empty** | “Log more working sets to see trends.” |
| **Error** | Chart data error. |
| **Loading** | Chart skeleton. |
| **Main actions** | Change metric/range; approve recommendation. |

---

## 11. Body composition (Progress default)

| | |
|--|--|
| **Purpose** | Primary progress view for composition metrics and goal to 15% BF. |
| **Desktop** | Main chart (metric filters) + latest scan card; comparison; goal gauge; improvements; weigh-ins; photo reminder. |
| **Mobile** | Sub-tabs Body Composition | Strength; stacked chart + lists. |
| **Components** | `MetricFilterTabs`, `CompositionChart`, `LatestScanCard`, `ScanDeltaList`, `GoalProgressRing`, `WeeklyWeighInChart`, `PhotoReminderCard`. |
| **States** | Multi-metric; single-metric; no scans yet. |
| **Empty** | Import scan + log weight CTAs. |
| **Error** | Incompatible overlay attempt blocked with message. |
| **Loading** | Chart skeleton ≥260px height mobile. |
| **Main actions** | Change metric/range; open scan; log weight; open photos. |

---

## 12. Scan import

| | |
|--|--|
| **Purpose** | One-step Evolt 360 PDF import. |
| **Desktop** | Dropzone + status; on success toast and navigate to scan detail / body comp. |
| **Mobile** | File picker + status. |
| **Components** | `PdfDropzone`, `ImportStatus`, `ErrorPanel`. |
| **States** | Idle; uploading; parsing; saved; duplicate; failed. |
| **Empty** | Prompt to upload Evolt PDF. |
| **Error** | Invalid format; missing fields; impossible values; parse fail. |
| **Loading** | Progress determinate if possible. |
| **Main actions** | Upload; retry; view scan. |

No manual review screen on success.

---

## 13. Scan history

| | |
|--|--|
| **Purpose** | List all imported scans. |
| **Desktop/Mobile** | Chronological list with weight, BF%, date. |
| **Components** | `ScanListItem`. |
| **States** | Loaded; empty. |
| **Empty** | Import CTA. |
| **Error** | Fetch error. |
| **Loading** | Skeletons. |
| **Main actions** | Open detail; import new. |

---

## 14. Scan detail

| | |
|--|--|
| **Purpose** | Full extracted metrics, segmental data, delta vs previous, link to original PDF. |
| **Desktop** | Two-column metrics + segmental; comparison sidebar. |
| **Mobile** | Stacked sections. |
| **Components** | `ScanMetricGrid`, `SegmentalTable`, `ScanDelta`, `PdfLink`. |
| **States** | With/without previous scan. |
| **Empty** | N/A. |
| **Error** | PDF fetch denied. |
| **Loading** | Metric skeletons. |
| **Main actions** | Open PDF; compare; delete (soft, rare). |

---

## 15. Progress photos

| | |
|--|--|
| **Purpose** | Capture/compare front/side/back sets every ~4 weeks. |
| **Desktop** | Timeline + comparison viewer (side-by-side + slider); upload set. |
| **Mobile** | Timeline; camera/gallery upload; slider fullscreen. |
| **Components** | `PhotoSetUploader`, `PoseGuideOverlay` (SVG), `ComparisonSlider`, `PhotoTimeline`. |
| **States** | Empty; uploading; comparing. |
| **Empty** | “Add your first photo set.” |
| **Error** | Upload/size/type failure. |
| **Loading** | Image placeholders. |
| **Main actions** | Upload set; compare dates; delete. |

Private by default.

---

## 16. Weekly weigh-in

| | |
|--|--|
| **Purpose** | Log body weight in kg. |
| **Desktop** | Compact modal/sheet from dashboard reminder or Progress. |
| **Mobile** | Bottom sheet; large numeric input. |
| **Components** | `WeightInput`, `DateField` (defaults today). |
| **States** | New; editing existing same-day entry. |
| **Empty** | Prompt with last weight hint. |
| **Error** | Out-of-range weight. |
| **Loading** | Saving. |
| **Main actions** | Save; cancel. |

---

## 17. Export

| | |
|--|--|
| **Purpose** | Generate Progress Review Pack for a date range. |
| **Desktop** | Form: range, include PDFs/photos/JSON toggles; generate; download links. |
| **Mobile** | Same stacked. |
| **Components** | `DateRangePicker`, `ExportOptions`, `JobStatus`. |
| **States** | Idle; generating; ready; failed. |
| **Empty** | N/A. |
| **Error** | Generation failure; empty range. |
| **Loading** | Progress for long jobs. |
| **Main actions** | Generate; download PDF/XLSX/zip. |

---

## 18. Settings

| | |
|--|--|
| **Purpose** | PIN change, remembered devices, cutting mode, timezone, reminders, danger zone. |
| **Desktop** | Settings sections in max-width column. |
| **Mobile** | Grouped list. |
| **Components** | `ChangePinForm`, `DeviceList`, `CuttingModeToggle`, `TimezoneSelect`, `ReminderToggles`. |
| **States** | Saved; dirty. |
| **Empty** | N/A. |
| **Error** | PIN mismatch; auth errors. |
| **Loading** | Save indicators. |
| **Main actions** | Change PIN; revoke device; toggle cutting mode; sign out / lock. |

---

## Cross-cutting UI states

| State | Behaviour |
|-------|-----------|
| Offline | Non-blocking chip: Saved offline → Synced |
| Skeletons | Match card geometry; no layout jump |
| Toasts | Success/error/info; brief |
| Leave guards | Active workout + dirty editors |
| Reduced motion | Disable non-essential transitions |
