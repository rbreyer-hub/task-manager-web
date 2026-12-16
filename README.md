# Task Board

A monday.com-style task manager: projects, tasks, statuses, priorities, due dates and reminders.
Vanilla JS, no build step. Data syncs through Firebase (Google sign-in + Firestore).

- **Navigation:** one menu on every device: Home, Today, Upcoming, Overdue, All tasks, Completed, then projects. On desktop it's the sidebar; on phones the bottom bar (Home, Today, +, Search, Menu) and Menu slides the same sidebar in. Back returns to the page you came from. Project pages show their path (Home › House › Bathroom) and their sub-projects as chips.
- **Parent projects:** a project with sub-projects holds no tasks of its own. Anything aimed at it (including dashboard tasks for General Tasks) goes to its first sub-project, uncategorized. Tasks already on a parent are moved there automatically, keeping their category; `movedFrom` on the task records where it was.
- **Parent pages:** show only cards linking to their child projects, with no task lists.
- **Quick add:** the box at the top of every page. Type and press Enter. It defaults to the page you're on (its project, or today on Today, tomorrow on Upcoming, the picked day on Calendar). Typed shortcuts override that: `#Project` (suggestions as you type), `!low` `!med` `!high` `!crit`, dates (`today`, `tomorrow`, `friday`, `on fri`, `next week`, `in 3 days`, `dec 5`, `2026-12-05`) and times (`3pm`, `at 15:00`, `noon`). Chips show what will be saved; × on a chip keeps those words in the title. **Details** opens the full form with what you typed. Parsing lives in `quick-add.js`.
- **Search / jump to:** `Ctrl+K` / `⌘K`, `/`, or Search on phones. Finds tasks by title, notes, subtasks and comments, and jumps to any list or project. "Show matches in …" filters the current page (Clear in the bar under the box).
- **Backup:** the download button in the top bar saves every project and task (all fields, including subtasks and comments) as a JSON file.
- **Layouts:** Table (color-coded groups, click-to-change status/priority pills, inline due dates), Kanban (drag cards between statuses) and Calendar (click a day to list what's due). Each project remembers its own layout.
- **Statuses:** Not started, Working on it, Stuck, Done
- **Priorities:** Low, Medium, High, Critical (red, with a "!" mark)
- **Subtasks:** checklist items under each task. Check off, rename (click the text) or remove them right in the table, or in the task panel.
- **Categories:** optional sections inside a project (e.g. Kitchen, Garden). Each gets its own group in the table; add them below the groups or in Edit project, pick one in the task panel, or drag a task between groups. The ⋯ on a category renames, recolors, reorders or deletes it (its tasks move to To Do). The built-in To Do group can be renamed from the same menu. Stored as `categories: [{id,name,color}]` on the project and `categoryId` on the task.
- **Images:** in a saved task's panel, **+ Add images** (files, or camera/photos on a phone) or paste a screenshot. They're compressed to JPEG in the browser and stored in `users/{uid}/images/{id}`; the task only holds `images: [{id,name}]`. Included in the backup.
- **Editing:** click a task to open the side panel; edit or delete projects with the pencil next to the project title
- **Reminders:** browser notifications (click the bell in the top bar to allow them) plus an in-app toast. They fire while the app is open in any tab; reminders missed while it was closed fire the next time you open it.
- **Hide completed:** toolbar switch hides finished tasks in Table, Kanban and Calendar (remembered per browser; the Completed view ignores it).
- **Move between projects:** on a computer, drag a task (the ⋮⋮ handle on a table row, or a Kanban card) onto a project in the sidebar. Undo is offered. On phones, change Project in the task panel.
- **Reorder:** drag the ⋮⋮ handle on a table row (mouse or touch), or focus it and use the arrow keys. Works in project views and All tasks; in All tasks, dropping into another project's group moves the task there. Today/Upcoming/Overdue stay sorted by due date.
- **Shortcuts:** `N` quick add · `Shift+N` full task form · `Ctrl+K` / `⌘K` or `/` search

Firestore layout: `users/{uid}/projects/{id}` and `users/{uid}/tasks/{id}`, covered by the
`users/{userId}/{document=**}` rule in the shared `budget-planner-fb` project.

When editing `app.js`, `quick-add.js` or `styles.css`, bump the `?v=` query string in `index.html` so browsers pick up the change.
