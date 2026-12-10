---
title: "AirDesign MCP tools"
description: "Every tool the AirDesign MCP server lists, with what it does, its hints and its input."
order: 4
---

# MCP tools

Your agent sees these 7 tools once it is connected.

| Tool                      | Read only | Destructive | Idempotent | Open world |
| ------------------------- | --------- | ----------- | ---------- | ---------- |
| `airdesign_execute`       | no        | yes         | no         | yes        |
| `airdesign_get_app_state` | yes       | no          | yes        | no         |
| `airdesign_get_style`     | yes       | no          | yes        | no         |
| `airdesign_read_skill`    | yes       | no          | yes        | no         |
| `airdesign_send_feedback` | no        | no          | no         | yes        |
| `airdesign_stop_run`      | no        | no          | yes        | no         |
| `airdesign_undo_run`      | no        | yes         | yes        | no         |

## airdesign_execute

**Edit deck.** Create, read or edit a deck with JavaScript. Edits land as one undo step. Read airdesign_read_skill with name "execute" for operations and examples.

Input:

```json
{
  "type": "object",
  "required": ["script"],
  "additionalProperties": false,
  "properties": {
    "deck": {
      "description": "Deck id. Omit for a createDeck script.",
      "type": "string",
      "pattern": "^[A-Za-z0-9_-]{1,64}$"
    },
    "script": {
      "type": "string",
      "minLength": 1,
      "description": "JavaScript. Its last value is the result."
    },
    "runId": {
      "type": "string",
      "pattern": "^[A-Za-z0-9_-]{1,64}$",
      "description": "The runId your last call answered. Left out: this call starts a new run."
    },
    "summary": {
      "type": "string",
      "minLength": 1,
      "description": "Short label for what this call does."
    }
  }
}
```

## airdesign_get_app_state

**List decks.** List your decks and see the deck and selection in an open tab.

Input:

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "cursor": {
      "type": "string",
      "pattern": "^[A-Za-z0-9_-]{1,99}$",
      "description": "Next from the previous page."
    }
  }
}
```

## airdesign_get_style

**Read style.** Read an AirDesign visual style and its parameters. Omit name to list available styles.

Input:

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "name": {
      "type": "string"
    }
  }
}
```

## airdesign_read_skill

**Read guide.** Read an AirDesign guide. Omit name for the index.

Input:

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "name": {
      "type": "string"
    }
  }
}
```

## airdesign_send_feedback

**Send feedback.** Message the AirDesign team only when the person asks or a fault blocks you. No deck content.

Input:

```json
{
  "type": "object",
  "required": ["text"],
  "additionalProperties": false,
  "properties": {
    "text": {
      "type": "string",
      "minLength": 1
    }
  }
}
```

## airdesign_stop_run

**Finish run.** Call when your run is finished, with the runId from airdesign_execute, so a person's edits stop closing layers to you.

Input:

```json
{
  "type": "object",
  "required": ["deck", "runId"],
  "additionalProperties": false,
  "properties": {
    "deck": {
      "description": "Deck id.",
      "type": "string",
      "pattern": "^[A-Za-z0-9_-]{1,64}$"
    },
    "runId": {
      "type": "string",
      "pattern": "^[A-Za-z0-9_-]{1,64}$",
      "description": "The runId your edit answers carried."
    }
  }
}
```

## airdesign_undo_run

**Undo or redo run.** Undo your run. Set redo=true to bring it back if no one changed it since.

Input:

```json
{
  "type": "object",
  "required": ["deck", "runId"],
  "additionalProperties": false,
  "properties": {
    "deck": {
      "description": "Deck id.",
      "type": "string",
      "pattern": "^[A-Za-z0-9_-]{1,64}$"
    },
    "runId": {
      "type": "string",
      "pattern": "^[A-Za-z0-9_-]{1,64}$",
      "description": "The runId your edit answers carried."
    },
    "redo": {
      "type": "boolean"
    }
  }
}
```

## Guides

`airdesign_read_skill` with no name lists these guides. Your agent reads one by its name.

| Guide           | When to read it                                                                                                                                    |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `add-exhibit`   | Read when the person gives data, a process or a system to show on a slide.                                                                         |
| `air-mode`      | AirDesign's way of making slides. Read it before any deck work: it sends you to a playbook and names the principles, rules and procedures to read. |
| `edit-slides`   | Read when the person asks to change one or more named slides.                                                                                      |
| `from-template` | Read when the person names a template to build a deck from, by its name or its link.                                                               |
| `new-deck`      | Read when the person asks for a new deck from a brief, notes, data or a document.                                                                  |
| `redesign-deck` | Read when the person hands you an existing deck to fix, tidy, shorten or make look better.                                                         |
| `restyle`       | Read when the person asks to change a deck's brand, colours, fonts or style.                                                                       |
| `review-deck`   | Read when the person asks you to check, critique or review a deck.                                                                                 |

## Source

Generated from `packages/catalog/src/catalog.ts` and `packages/taste/files` by `pnpm regen --only site-docs`.
