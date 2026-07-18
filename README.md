# Physique App

AI-driven physique training — structured programs, progressive overload tracking, body composition phases, and nutrition logging.

Forked from Prixi V2 with a clean git history.

## Stack

- React 18 + Vite
- TypeScript (strict)
- Tailwind CSS (dark-first "void & volt" token system)
- Firebase Auth + Firestore
- Framer Motion
- PWA (vite-plugin-pwa)

## Features

### AI Training Engine
Six specialized agents (Coach, Recovery, Progression, Habit, Physique, Athlete) analyse user context and vote on each workout. A decision fusion layer combines their outputs into a dynamically generated session with explanations.

### Physique Program Layer
- **Training Programs** — PPL split, repeatable 2x/week, with per-day exercise slots
- **Progression Logging** — per-exercise, per-session tracking (weight, reps, RPE) to detect progressive overload stalls
- **Physique Phases** — lean bulk / cut / maintenance cycles with macro targets and end conditions
- **Body Metrics** — bodyweight, waist, body fat %, progress photos
- **Nutrition Logs** — daily macros with manual or estimated source

### Exercise Library
41 movements across 6 categories: push, pull, squat, hinge, core, carry.

### Auth
Firebase email/password authentication with session context.

## Folder Structure

```
src/
  app/                    App.tsx — composition root, routing
  components/
    ui/                   Button, Input, TelemetryCard
    layout/               AppShell, BottomNav, PageTransition
  features/
    auth/                 Authentication module
      components/         LoginForm
      hooks/              useAuth
      services/           authService (Firebase Auth)
      types.ts
    training/             AI training engine
      agents/             6 specialized agents + fusion layer
      data/               Movement template library (41 exercises)
      engine/             Training engine (agent-driven generation)
      hooks/              useTrainingEngine
      services/           trainingService (Firestore CRUD)
      types.ts
    physique/             Physique program layer
      services/           physiqueService (Firestore CRUD — 5 collections)
      types.ts
  lib/                    firebase.ts, utils.ts
  mock/                   dashboardMock (temporary seed data)
  pages/                  Dashboard, Training, Progress, Settings
  providers/              AuthProvider
  styles/                 globals.css — design tokens
  types/                  env.d.ts
  main.tsx
```

## Design Tokens — "Void & Volt"

| Token | Value | Use |
|-------|-------|-----|
| `--color-background` | `#0A0A0F` | Near-black, cold-violet undertone |
| `--color-surface` | `#14141C` | Card/panel backgrounds |
| `--color-surface-elevated` | `#1C1C28` | Hovered or elevated surfaces |
| `--color-border` | `#2A2A38` | Dividers and card borders |
| `--color-primary` | `#7C5CFC` | Volt purple — primary actions |
| `--color-xp` | `#F2B705` | Amber — XP / level-up only |
| `--color-danger` | `#EF4444` | Errors, destructive |
| `--color-text-primary` | `#F4F4F5` | Primary text |
| `--color-text-muted` | `#A1A1AA` | Secondary text |

**Fonts:** Space Grotesk (display) / Inter (body) / JetBrains Mono (stats — `.stat-figure`)

**Components:** `Button` (primary/ghost), `Input`, `TelemetryCard` (accent bar + trend + mono figure), `AppShell`, `BottomNav`, `PageTransition`

## Firestore Collections

| Collection | Document | Purpose |
|------------|----------|---------|
| `workouts` | WorkoutSession | AI-generated workout sessions |
| `training_programs` | TrainingProgram | PPL split programs with weekly progression |
| `progression_logs` | ProgressionLog | Per-exercise load/rep tracking |
| `physique_phases` | PhysiquePhase | Bulk/cut/maintenance cycles with macro targets |
| `body_metrics` | BodyMetricLog | Bodyweight, waist, body fat %, photos |
| `nutrition_logs` | NutritionLog | Daily macro tracking |

## Setup

```bash
npm install
cp .env.example .env.local   # fill in Firebase project values
npm run dev
```

You need a Firebase project with:
- **Authentication** → Email/Password enabled
- **Firestore** → Database created with appropriate security rules

## Development Roadmap

1. ~~Foundation — architecture, theme, auth, PWA~~
2. ~~Physique Program — types, Firestore schema, CRUD layer~~
3. Program UI — program builder, workout day editor
4. Progression UI — exercise logging, overload detection
5. Body Metrics UI — weigh-in form, trend charts, progress photos
6. Nutrition UI — daily macro logger, phase-aligned targets
7. Polish — animations, empty states, offline behavior
