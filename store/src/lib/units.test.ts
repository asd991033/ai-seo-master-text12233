import { test } from "node:test";
import assert from "node:assert/strict";
import { convertDims, convertText, unitFor } from "./units";

test("美國用英吋，其他市場用公分", () => {
  assert.equal(unitFor("us"), "in");
  assert.equal(unitFor("tw"), "cm");
  assert.equal(unitFor("uk"), "cm");
});

test("英吋換公分", () => {
  assert.equal(convertDims("客製化桌布60×90吋", "cm"), "客製化桌布152×229cm");
  assert.equal(convertDims("Wall Art 12x16 in (Portrait)", "cm"), "Wall Art 30x41cm (Portrait)");
  assert.equal(convertDims('40"x30"', "cm"), "102x76cm");
  assert.equal(convertDims("24 inches", "cm"), "61cm");
});

test("公分換英吋", () => {
  assert.equal(convertDims("Badge 6cm", "in"), "Badge 2.4 in");
  assert.equal(convertDims("12x16 in", "in"), "12x16 in");
});

test("兩種單位並列時只留目標單位", () => {
  assert.equal(convertDims("137cm/54in", "cm"), "137cm");
  assert.equal(convertDims("137cm/54in", "in"), "54in");
  assert.equal(convertDims("4in（10cm）", "cm"), "10cm");
  assert.equal(convertDims("4in（10cm）", "in"), "4in");
});

test("不是尺寸的不動", () => {
  assert.equal(convertDims("3 in 1 Cable", "cm"), "3 in 1 Cable");
  assert.equal(convertDims("12 oz Mug", "cm"), "12 oz Mug");
  assert.equal(convertDims("Size XL", "in"), "Size XL");
});

test("尺碼表：表頭標公分的欄位，沒寫單位的數字也換成英吋", () => {
  const t = "Size｜Chest (cm)｜Length (cm)\nS｜100cm｜25.5";
  assert.equal(convertText(t, "in"), "Size｜Chest (in)｜Length (in)\nS｜39.4 in｜10");
  assert.equal(convertText(t, "cm"), t);
});
