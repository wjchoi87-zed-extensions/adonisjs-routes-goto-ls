# @wjchoi87/adonisjs-routes-goto-ls

Micro Language Server for AdonisJS v6 route tuple Go to Definition.

The server is editor-neutral. It is currently used by the Zed extension [`zed-adonisjs-routes-goto`](https://github.com/wjchoi87-zed-extensions/zed-adonisjs-routes-goto).

## Install

```sh
npm install -g @wjchoi87/adonisjs-routes-goto-ls
```

For local development:

```sh
npm install -g .
```

## Run

```sh
adonisjs-routes-goto-ls --stdio
```

Only stdio transport is supported. Other arguments are rejected before the server opens an LSP connection.

## Supported Route Targets

```ts
import UsersController from "#controllers/users_controller";

const LazyUsersController = () => import("#controllers/users_controller");
const ImportedUsersController = import("#controllers/users_controller");

router.get("/users", [UsersController, "index"]);
router.get("/users/:id", [LazyUsersController, "show"]);
router.get("/users/property", [ImportedUsersController, "propertyIndex"]);
```

- Clicking the controller identifier resolves to the controller file.
- Clicking the method string resolves to the class method, property handler, or exported function.
- `package.json#imports["#controllers/*"]` is used for controller resolution.
- `.ts` source files are preferred over `.js` mapping targets.
- Nested Adonis apps inside a parent workspace are supported.

## Non-goals

This server only provides `textDocument/definition`.

It does not provide completion, hover, diagnostics, formatting, rename, references, code actions, document symbols, workspace symbols, or TypeScript language features.

## Verification

```sh
npm run typecheck
npm test
npm pack --dry-run --json
```
