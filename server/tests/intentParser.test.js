const path = require('path');
const fs = require('fs');

const testDbPath = path.join(__dirname, 'test-nlu.db');
process.env.DB_PATH = testDbPath;

const db = require('../src/db/database');
const { seed } = require('../src/db/seed');
const { analyzeTranscript } = require('../src/services/nluEngine');

beforeAll(() => {
  seed();
});

afterAll(() => {
  db.close();
  if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  if (fs.existsSync(testDbPath + '-wal')) fs.unlinkSync(testDbPath + '-wal');
  if (fs.existsSync(testDbPath + '-shm')) fs.unlinkSync(testDbPath + '-shm');
});

describe('Dynamic DB-Driven Multi-Intent NLU Engine (Any City)', () => {
  test('extracts entities + acreage for any city via preposition', () => {
    const result = analyzeTranscript(
      'I need a 45 HP tractor tomorrow morning for my 2-acre field in Delhi'
    );
    expect(result.intent).toBe('book_equipment');
    expect(result.equipment_type).toBe('tractor');
    expect(result.timeframe).toBe('tomorrow morning');
    expect(result.location).toBe('Delhi');
    expect(result.acres).toBe(2);
  });

  test('extracts any city from Hinglish postposition (mein)', () => {
    const result = analyzeTranscript('Mujhe kal subah Bhopal mein tractor chahiye');
    expect(result.intent).toBe('book_equipment');
    expect(result.equipment_type).toBe('tractor');
    expect(result.timeframe).toBe('tomorrow morning');
    expect(result.location).toBe('Bhopal');
  });

  test('classifies check_price intent', () => {
    const result = analyzeTranscript('How much does a harvester cost per hour?');
    expect(result.intent).toBe('check_price');
    expect(result.equipment_type).toBe('harvester');
  });

  test('classifies check_weather intent', () => {
    const result = analyzeTranscript('How is the weather tomorrow for ploughing?');
    expect(result.intent).toBe('check_weather');
  });

  test('classifies cancel_booking intent', () => {
    const result = analyzeTranscript('Please cancel my last booking');
    expect(result.intent).toBe('cancel_booking');
  });

  test('adapts dynamically when a new city and machine are added to SQLite', () => {
    db.prepare(`
      INSERT INTO providers (owner_name, equipment_type, location_zone, phone_number)
      VALUES ('Test Owner', 'drone', 'nellore', '+91-9999999999')
    `).run();

    const result = analyzeTranscript('I need a drone tomorrow morning in Nellore');
    expect(result.intent).toBe('book_equipment');
    expect(result.equipment_type).toBe('drone');
    expect(result.location).toBe('Nellore');
  });

  test('adapts to noisy speech-to-text typos and rural accent misspellings', () => {
    const result = analyzeTranscript('uhh trackter in Nashik tomorow morning 3 ekad');
    expect(result.intent).toBe('book_equipment');
    expect(result.equipment_type).toBe('tractor');
    expect(result.location).toBe('Nashik');
    expect(result.acres).toBe(3);
  });

  test('classifies pure gibberish as unknown gracefully', () => {
    const result = analyzeTranscript('asdfg zzz qqq');
    expect(result.intent).toBe('unknown');
    expect(result.equipment_type).toBeNull();
  });
});
