import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  afterText,
  bookingLine,
  compareRows,
  dayText,
  duration,
  durationShort,
  episodeAdj,
  episodeShort,
  fillTokens,
  included,
  notIncluded,
  stats,
  type PackageFacts,
} from "../src/lib/packages";

// The three packages exactly as the approved design describes them.
const gubala: PackageFacts = { slug: "gubala", name: "Gubala", priceBirr: 20000, sort: 1, isPick: false, cameras: 1, recordingMaxMin: 45, episodeMinMin: 20, episodeMaxMin: 30, gimbal: false, gallery: false, driveWithNames: false };
const hubii: PackageFacts = { slug: "hubii", name: "Hubii", priceBirr: 42000, sort: 2, isPick: true, cameras: 2, recordingMaxMin: 90, episodeMinMin: 60, episodeMaxMin: 60, gimbal: false, gallery: true, driveWithNames: false };
const labata: PackageFacts = { slug: "labata", name: "Labata", priceBirr: 60000, sort: 3, isPick: false, cameras: 3, recordingMaxMin: 120, episodeMinMin: 60, episodeMaxMin: 90, gimbal: true, gallery: true, driveWithNames: true };
const all = [labata, gubala, hubii]; // deliberately out of order

test("durations", () => {
  assert.equal(duration(45), "45 minutes");
  assert.equal(duration(60), "1 hour");
  assert.equal(duration(90), "1½ hours");
  assert.equal(duration(120), "2 hours");
  assert.equal(duration(75), "75 minutes");
  assert.equal(durationShort(45), "45 min");
  assert.equal(durationShort(90), "1½ hours");
});

test("episode lengths match the design", () => {
  assert.equal(episodeAdj(gubala), "20–30 minute");
  assert.equal(episodeAdj(hubii), "1 hour");
  assert.equal(episodeAdj(labata), "1–1½ hour");
  assert.equal(episodeShort(gubala), "20–30 min");
  assert.equal(episodeShort(hubii), "1 hour");
  assert.equal(episodeShort(labata), "1–1½ hours");
});

test("included lists match the design package pages", () => {
  const t = (p: PackageFacts) => included(p).map((i) => [i.icon, i.title, i.sub]);
  assert.deepEqual(t(gubala), [
    ["cam", "1 camera", "with its own operator"],
    ["clock", "Up to 45 minutes", "of recording"],
    ["play", "20–30 minute episode", "edited for you"],
    ["mic", "Professional sound", "studio microphones"],
    ["drive", "Flash drive", "to keep forever"],
  ]);
  assert.deepEqual(t(hubii), [
    ["cam", "2 cameras", "each with its own operator"],
    ["clock", "Up to 1½ hours", "of recording"],
    ["play", "1 hour episode", "edited for you"],
    ["mic", "Professional sound", "studio microphones"],
    ["gallery", "Private gallery", "to share online"],
    ["drive", "Flash drive", "to keep forever"],
  ]);
  assert.deepEqual(t(labata), [
    ["cam", "3 cameras", "each with its own operator"],
    ["clock", "Up to 2 hours", "of recording"],
    ["play", "1–1½ hour episode", "edited for you"],
    ["mic", "Professional sound", "studio microphones"],
    ["gimbal", "Gimbal shots", "for movement"],
    ["gallery", "Private gallery", "to share online"],
    ["drive", "Flash drive", "with your names on it"],
  ]);
});

test("stats match the design", () => {
  const t = (p: PackageFacts) => stats(p).map((s) => [s.pre, s.num, s.rest, s.unit, s.label]);
  assert.deepEqual(t(gubala), [["", 1, "", "camera", "with its own operator"], ["up to ", 45, "", "min", "of recording"], ["", 20, "–30", "min", "edited episode"]]);
  assert.deepEqual(t(hubii), [["", 2, "", "cameras", "each with its own operator"], ["up to ", 90, "", "min", "of recording"], ["", 60, "", "min", "edited episode"]]);
  assert.deepEqual(t(labata), [["", 3, "", "cameras", "each with its own operator"], ["up to ", 120, "", "min", "of recording"], ["", 60, "–90", "min", "edited episode"]]);
});

test("day and after texts match the design", () => {
  assert.equal(dayText(gubala), "Up to 45 minutes of conversations, filmed on one camera.");
  assert.equal(dayText(hubii), "Up to 1½ hours of conversations, filmed from two angles.");
  assert.equal(dayText(labata), "Up to 2 hours of conversations, with three cameras and gimbal shots.");
  assert.equal(afterText(gubala), "Your 20–30 minute episode, on a flash drive.");
  assert.equal(afterText(hubii), "Your 1 hour episode, in a private gallery and on a flash drive.");
  assert.equal(afterText(labata), "Your 1–1½ hour episode, in a private gallery and on a flash drive with your names.");
});

test("not-included sentences match the corrected design", () => {
  assert.deepEqual(notIncluded(gubala, all), {
    text: "The private online gallery starts with Hubii, and gimbal shots come with Labata.",
    see: { name: "Hubii", slug: "hubii" },
  });
  assert.deepEqual(notIncluded(hubii, all), { text: "Gimbal shots come with Labata.", see: { name: "Labata", slug: "labata" } });
  assert.deepEqual(notIncluded(labata, all), { text: "Everything Norey offers, in one package." });
});

test("booking lines are built from facts (fixes the old Labata 'up to 1½ hour' text)", () => {
  assert.equal(bookingLine(gubala), "1 camera · 20–30 minute episode");
  assert.equal(bookingLine(hubii), "2 cameras · 1 hour episode · gallery");
  assert.equal(bookingLine(labata), "3 cameras · 1–1½ hour episode · gallery · gimbal shots");
});

test("compare table is sorted and matches the design", () => {
  const rows = compareRows(all);
  assert.deepEqual(rows.map((r) => r.label), ["Cameras", "Recording", "Episode", "Sound", "Gimbal shots", "Online gallery", "Flash drive"]);
  assert.deepEqual(rows[1].cells.map((c) => c?.title), ["Up to 45 min", "Up to 1½ hours", "Up to 2 hours"]);
  assert.deepEqual(rows[2].cells.map((c) => c?.title), ["20–30 min", "1 hour", "1–1½ hours"]);
  assert.deepEqual(rows[4].cells.map((c) => c === null), [true, true, false]);
  assert.deepEqual(rows[5].cells.map((c) => c === null), [true, false, false]);
  assert.deepEqual(rows[6].cells.map((c) => c?.sub), [undefined, undefined, "with your names"]);
});

test("site-text placeholders follow the packages", () => {
  assert.equal(fillTokens("{recordingRange} of easy, unscripted conversation.", all), "45 minutes to 2 hours of easy, unscripted conversation.");
  assert.equal(fillTokens("{galleryPackages} also come with a private online gallery.", all), "Hubii and Labata also come with a private online gallery.");
  assert.equal(fillTokens("{namesPackages} arrives on a flash drive made for the two of you.", all), "Labata arrives on a flash drive made for the two of you.");
  // A price/feature change in the admin flows straight into the words.
  assert.equal(fillTokens("{galleryPackages}", [{ ...gubala, gallery: true }, hubii, labata]), "Gubala, Hubii and Labata");
});
