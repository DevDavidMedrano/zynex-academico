import { describe, expect, it } from "vitest";
import { deliveryRate, followUpReasons } from "./follow-up";

const t = { risk: 7, attendance: 85 };

describe("motivos de seguimiento (beta reportes)", () => {
  it("promedio 6.9 → «promedio bajo»; 7.0 → nada; null → nada", () => {
    expect(followUpReasons({ final: 6.9, attendance: null, missing: 0 }, t)).toEqual(["low_average"]);
    expect(followUpReasons({ final: 7, attendance: null, missing: 0 }, t)).toEqual([]);
    expect(followUpReasons({ final: null, attendance: null, missing: 0 }, t)).toEqual([]);
  });

  it("asistencia 84 → motivo; 85 → nada; 2 no entregadas → motivo; 1 → nada; los tres juntos", () => {
    expect(followUpReasons({ final: null, attendance: 84, missing: 0 }, t)).toEqual(["attendance"]);
    expect(followUpReasons({ final: null, attendance: 85, missing: 1 }, t)).toEqual([]);
    expect(followUpReasons({ final: null, attendance: null, missing: 2 }, t)).toEqual(["missing_work"]);
    expect(followUpReasons({ final: 6, attendance: 80, missing: 3 }, t)).toEqual([
      "low_average",
      "attendance",
      "missing_work",
    ]);
  });

  it("% de entregas: exentas y en plazo no cuentan; sin evaluables → null", () => {
    expect(
      deliveryRate([
        { mark: null, value: 9 },
        { mark: "SC", value: null },
        { mark: "NE", value: null },
        { mark: "EX", value: null },
        { mark: "PENDING", value: null },
      ]),
    ).toBeCloseTo(66.667, 2);
    expect(deliveryRate([{ mark: "PENDING", value: null }])).toBeNull();
  });
});
