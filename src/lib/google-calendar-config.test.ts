import { describe, expect, it } from "vitest";
import { OFFICE_CALENDAR_ID } from "./google-calendar-config";

describe("office calendar selection", () => {
  it("selects only the administrator's Agenda Jurídica", () => {
    expect(OFFICE_CALENDAR_ID).toBe(
      "215bbdc62989af91d4af4fa4dc240a44bbe33d0e2e3f2c512fdd8f1aada60e92@group.calendar.google.com",
    );
  });
});