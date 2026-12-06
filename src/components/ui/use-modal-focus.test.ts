// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useModalFocus } from "./use-modal-focus";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const CREATE_DIALOGS = [
  "src/features/employees/employee-dialogs.tsx",
  "src/features/shops/shop-dialogs.tsx",
  "src/features/vehicles/vehicle-dialogs.tsx",
  "src/features/expenses/expense-form-dialog.tsx",
  "src/features/settings-system/user-dialogs.tsx",
  "src/features/stakeholders/stakeholder-dialogs.tsx",
  "src/features/billing/company-dialogs.tsx",
  "src/features/sales/admin-sales.tsx",
];

function DialogHarness({
  label,
  onClose,
  busy = false,
}: {
  label: string;
  onClose: () => void;
  busy?: boolean;
}) {
  const ref = useModalFocus<HTMLDivElement>(onClose, busy);
  return createElement(
    "div",
    { ref, role: "dialog", "aria-modal": "true", tabIndex: -1, "data-label": label },
    createElement("button", { type: "button" }, "First"),
    createElement("button", { type: "button" }, "Last"),
  );
}

describe("useModalFocus", () => {
  let host: HTMLDivElement;
  let root: Root;
  const originalRects = Element.prototype.getClientRects;

  beforeEach(() => {
    Element.prototype.getClientRects = function getClientRects() {
      return { length: 1 } as DOMRectList;
    };
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    Element.prototype.getClientRects = originalRects;
  });

  async function render(node: ReactNode) {
    await act(async () => {
      root.render(node);
    });
  }

  function dialog(label: string) {
    const element = host.querySelector(`[data-label="${label}"]`);
    if (!(element instanceof HTMLElement)) throw new Error(`Missing dialog ${label}`);
    return element;
  }

  function press(key: string, shiftKey = false) {
    const event = new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true });
    act(() => {
      document.dispatchEvent(event);
    });
    return event;
  }

  it("closes the top dialog on Escape and leaves a dialog underneath open", async () => {
    const closed: string[] = [];
    await render(
      createElement(
        "div",
        null,
        createElement(DialogHarness, { label: "lower", onClose: () => closed.push("lower") }),
        createElement(DialogHarness, { label: "top", onClose: () => closed.push("top") }),
      ),
    );

    press("Escape");

    expect(closed).toEqual(["top"]);
    expect(document.activeElement).toBe(dialog("top").querySelector("button"));
  });

  it("does not close while the dialog is busy", async () => {
    let closed = 0;
    await render(createElement(DialogHarness, { label: "busy", onClose: () => closed++, busy: true }));

    press("Escape");

    expect(closed).toBe(0);
  });

  it("wraps Tab and Shift+Tab inside the dialog", async () => {
    await render(createElement(DialogHarness, { label: "trap", onClose: () => undefined }));
    const buttons = dialog("trap").querySelectorAll("button");
    const first = buttons[0];
    const last = buttons[1];
    if (!(first instanceof HTMLElement) || !(last instanceof HTMLElement)) {
      throw new Error("Dialog buttons were not rendered");
    }

    last.focus();
    press("Tab");
    expect(document.activeElement).toBe(first);

    press("Tab", true);
    expect(document.activeElement).toBe(last);
  });
});

describe("create dialogs use the focus hook", () => {
  it("attaches the shared Escape and focus trap to every create dialog", () => {
    const root = path.resolve(__dirname, "../../..");
    for (const file of CREATE_DIALOGS) {
      const source = readFileSync(path.join(root, file), "utf8");
      expect(source, file).toContain('from "@/components/ui/use-modal-focus"');
      expect(source, file).toContain("useModalFocus");
      expect(source, file).toContain("ref={dialogRef}");
      expect(source, file).toContain("tabIndex={-1}");
    }
  });
});
