// Drives a VS Code window started with --remote-debugging-port, through the Chrome DevTools
// Protocol. Usage: node cdp.mjs <action> [argument]. See SKILL.md next to this file.
//
//   state               Window title, notifications, open dialog and quick pick items, as JSON.
//   command <title>     Runs a command from the Command Palette (F1), such as
//                       "Authenticate with SuperOffice".
//   click <name>        Clicks the visible element whose aria-label or text is exactly <name>.
//   key <key>           Presses a key: Enter, Escape, Tab, F1, ArrowDown, ArrowUp.
//   type <text>         Types text into the focused element.
//   eval <expression>   Evaluates JavaScript in the page and prints the result as JSON.
//   shot <file.png>     Saves a screenshot.
//
// CDP_PORT picks the port (default 9334). CDP_TARGET picks the page by a part of its title or
// URL (default "Extension Development Host"); a webview is its own target, with a
// vscode-webview:// URL that names the extension.

import { writeFileSync } from "node:fs";

const port = process.env.CDP_PORT ?? "9334";
const targetMatch = process.env.CDP_TARGET ?? "Extension Development Host";
const [action, argument = ""] = process.argv.slice(2);

const KEYS = {
  Enter: 13,
  Escape: 27,
  Tab: 9,
  F1: 112,
  ArrowDown: 40,
  ArrowUp: 38,
};

const STATE_EXPRESSION = `(() => {
  const texts = (selector) => [...document.querySelectorAll(selector)].map((e) => e.innerText.trim()).filter(Boolean);
  return {
    title: document.title,
    notifications: texts(".notification-list-item-message"),
    dialog: texts(".monaco-dialog-box")[0] ?? null,
    quickPick: texts(".quick-input-widget .monaco-list-row .label-name"),
  };
})()`;

/**
 * Builds the page expression that finds the visible element named `name` and returns its
 * centre, or null.
 * @param {string} name - The element's exact aria-label or text.
 * @returns {string} The expression.
 */
function findExpression(name) {
  return `(() => {
    const name = ${JSON.stringify(name)};
    const centre = (e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    };
    // A box can have a size and still be hidden, off-screen or covered, so only an element that
    // receives a click at its own centre counts.
    const receivesClick = (e) => {
      const { x, y } = centre(e);
      const hit = document.elementFromPoint(x, y);
      return hit !== null && (e === hit || e.contains(hit));
    };
    const matches = [...document.querySelectorAll("*")].filter(
      (e) => e.getAttribute("aria-label") === name || e.textContent.trim() === name,
    );
    // Ancestors with the same text come first in document order; the last match is the deepest.
    const element = matches.filter(receivesClick).at(-1);
    return element ? centre(element) : null;
  })()`;
}

/**
 * Opens a DevTools connection to the page that matches CDP_TARGET.
 * @returns {Promise<{send: (method: string, params?: object) => Promise<any>, close: () => void}>}
 * A function that sends one protocol command and resolves with its result, and one that closes
 * the connection.
 */
async function connect() {
  const targets = await (await fetch(`http://localhost:${port}/json`)).json();
  const target = targets.find((t) => t.title.includes(targetMatch) || t.url.includes(targetMatch));
  if (!target) {
    throw new Error(`No debugging target matches "${targetMatch}" on port ${port}.`);
  }
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  let nextId = 0;
  let closedError = null;
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    pending.get(message.id)?.resolve(message);
    pending.delete(message.id);
  };
  const failAll = (error) => {
    closedError ??= error;
    for (const request of pending.values()) request.reject(closedError);
    pending.clear();
  };
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () =>
      reject(new Error(`Could not connect to "${targetMatch}" on port ${port}.`));
  });
  socket.onerror = () => failAll(new Error("The debugging connection failed."));
  socket.onclose = () => failAll(new Error("The debugging connection closed."));
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      if (closedError) {
        reject(closedError);
        return;
      }
      const id = ++nextId;
      pending.set(id, {
        resolve: (message) =>
          message.error ? reject(new Error(message.error.message)) : resolve(message.result),
        reject,
      });
      socket.send(JSON.stringify({ id, method, params }));
    });
  return { send, close: () => socket.close() };
}

/**
 * Waits a moment, so the window can react before the next step.
 * @param {number} ms - The time to wait, in milliseconds.
 * @returns {Promise<void>} Resolves after the wait.
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Presses and releases one key.
 * @param {(method: string, params?: object) => Promise<any>} send - Sends a protocol command.
 * @param {string} key - A name from KEYS.
 * @returns {Promise<void>} Resolves when the key is released.
 */
async function pressKey(send, key) {
  const code = KEYS[key];
  if (code === undefined) {
    throw new Error(`Unknown key "${key}". Use one of: ${Object.keys(KEYS).join(", ")}.`);
  }
  for (const type of ["rawKeyDown", "keyUp"]) {
    await send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: code });
  }
}

/**
 * Evaluates an expression in the page.
 * @param {(method: string, params?: object) => Promise<any>} send - Sends a protocol command.
 * @param {string} expression - The JavaScript to evaluate.
 * @returns {Promise<unknown>} The result, by value.
 */
async function evaluate(send, expression) {
  const { result, exceptionDetails } = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (exceptionDetails) {
    throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  }
  return result.value;
}

/**
 * Clicks the visible element named `name` with real mouse events, as a user would.
 * @param {(method: string, params?: object) => Promise<any>} send - Sends a protocol command.
 * @param {string} name - The element's exact aria-label or text.
 * @returns {Promise<void>} Resolves when the mouse button is released.
 */
async function click(send, name) {
  const point = await evaluate(send, findExpression(name));
  if (!point) {
    throw new Error(`No visible element named "${name}".`);
  }
  for (const type of ["mousePressed", "mouseReleased"]) {
    await send("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 });
  }
}

/**
 * Runs one action against the window.
 * @param {(method: string, params?: object) => Promise<any>} send - Sends a protocol command.
 * @returns {Promise<void>} Resolves when the action is done.
 */
async function run(send) {
  switch (action) {
    case "state":
      process.stdout.write(`${JSON.stringify(await evaluate(send, STATE_EXPRESSION), null, 2)}\n`);
      return;
    case "command":
      await pressKey(send, "F1");
      await sleep(600);
      await send("Input.insertText", { text: argument });
      await sleep(800);
      await pressKey(send, "Enter");
      return;
    case "click":
      await click(send, argument);
      return;
    case "key":
      await pressKey(send, argument);
      return;
    case "type":
      await send("Input.insertText", { text: argument });
      return;
    case "eval":
      process.stdout.write(`${JSON.stringify(await evaluate(send, argument), null, 2)}\n`);
      return;
    case "shot": {
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      writeFileSync(argument, Buffer.from(data, "base64"));
      return;
    }
    default:
      throw new Error(`Unknown action "${action}". See the comment at the top of cdp.mjs.`);
  }
}

const { send, close } = await connect();
try {
  await run(send);
} finally {
  close();
}
