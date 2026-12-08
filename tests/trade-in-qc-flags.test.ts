import { describe, it, expect } from "vitest";
import {
  QC_KEYS_BY_ITEM,
  TRADE_IN_AUDIO_ITEMS,
  TRADE_IN_GROUPS,
  TRADE_IN_SENSOR_ITEMS,
  buildQcFlags,
} from "@/components/trade-in/questionnaire";

/**
 * Titik QC di sheet 'Pemetaan QC' Excel Simulator_Trade_In_Ivalora-3.xlsx.
 * Kalau nama kuncinya berubah, RPC estimate_trade_in tidak lagi mengenali
 * jawaban customer -> harga ambil salah hitung.
 */
const EXCEL_QC_KEYS = [
  "lcd",
  "battery",
  "apple_id",
  "original_part",
  "firmware_modem",
  "face_id",
  "nfc",
  "lidar",
  "proximity",
  "camera_front",
  "camera_back",
  "speaker_top",
  "speaker_bottom",
  "mic",
  "vibrate",
  "buttons",
  "flash",
  "wifi_bt",
  "truetone",
  "gyroscope",
  "imei",
  "sim",
  "charging",
  "panic_log",
];

const ALL_ITEMS = [
  ...TRADE_IN_GROUPS.map((g) => g.id),
  ...TRADE_IN_SENSOR_ITEMS.map((i) => i.id),
  ...TRADE_IN_AUDIO_ITEMS.map((i) => i.id),
];

describe("pemetaan titik QC trade-in", () => {
  it("setiap titik QC Excel punya pemetaan dari pertanyaan atau data unit", () => {
    const mapped = new Set(Object.values(QC_KEYS_BY_ITEM).flat());
    // apple_id & imei berasal dari data unit, bukan daftar pertanyaan.
    // battery juga: pengurangannya dihitung dari Battery Health + status
    // baterai original, bukan dari centang OK/Gagal.
    mapped.add("apple_id");
    mapped.add("imei");
    mapped.add("battery");
    expect([...mapped].sort()).toEqual([...EXCEL_QC_KEYS].sort());
  });

  it("setiap pertanyaan punya pemetaan titik QC", () => {
    for (const id of ALL_ITEMS) {
      expect(QC_KEYS_BY_ITEM[id], `pertanyaan ${id} belum dipetakan`).toBeDefined();
    }
  });

  it("tidak ada pertanyaan yang memakai id yang bentrok", () => {
    expect(new Set(ALL_ITEMS).size).toBe(ALL_ITEMS.length);
  });
});

describe("buildQcFlags", () => {
  it("menandai titik sebagai gagal hanya dari jawaban selain normal", () => {
    const flags = buildQcFlags({
      k: "ok",
      f: ["ok"],
      camfront: "blur",
      spktop: "bad",
    });
    expect(flags.lcd).toBe(false);
    expect(flags.camera_front).toBe(true);
    expect(flags.speaker_top).toBe(true);
    expect(flags.speaker_bottom).toBe(false);
  });

  it("multi-select: satu masalah sudah cukup untuk menandai gagal", () => {
    const flags = buildQcFlags({ f: ["ws", "off"] });
    expect(flags.lcd).toBe(true);
  });

  it("kaca layar dan fungsi layar menyumbang ke titik LCD yang sama", () => {
    expect(buildQcFlags({ k: "sd" }).lcd).toBe(true);
    expect(buildQcFlags({ f: ["bi"] }).lcd).toBe(true);
  });

  it("data unit contributes apple_id dan imei", () => {
    const flags = buildQcFlags({}, { appleId: true, imei: false });
    expect(flags.apple_id).toBe(true);
    expect(flags.imei).toBeUndefined();
  });
});
