const request = require('supertest');
const path = require('path');
const fs = require('fs');

const testDbPath = path.join(__dirname, 'test-krishivoice.db');
process.env.DB_PATH = testDbPath;

const app = require('../src/app');
const db = require('../src/db/database');

afterAll(() => {
  db.close();
  if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  if (fs.existsSync(testDbPath + '-wal')) fs.unlinkSync(testDbPath + '-wal');
  if (fs.existsSync(testDbPath + '-shm')) fs.unlinkSync(testDbPath + '-shm');
});

describe('KrishiVoice API Endpoints', () => {
  test('GET /api/health returns 200 ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test('POST /api/booking confirms booking for any requested city', async () => {
    const res = await request(app)
      .post('/api/booking')
      .send({
        transcript: 'I need a tractor tomorrow morning in Pune'
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('confirmed');
    expect(res.body.booking.equipment_type).toBe('tractor');
    expect(res.body.booking.location).toBe('Pune');
    expect(res.body.booking.provider.owner_name).toBe('Ravi Kumar');
  });

  test('POST /api/booking dispatches nearest partner for any arbitrary Indian city (e.g. Delhi)', async () => {
    const res = await request(app)
      .post('/api/booking')
      .send({
        transcript: 'I need a tractor tomorrow morning in Delhi'
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('confirmed');
    expect(res.body.booking.location).toBe('Delhi');
  });

  test('POST /api/booking returns incomplete status when city is missing', async () => {
    const res = await request(app)
      .post('/api/booking')
      .send({
        transcript: 'I need a harvester tomorrow morning'
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('incomplete');
    expect(res.body.missing).toContain('location');
  });

  test('POST /api/booking completes multi-turn recovery when any city is passed', async () => {
    const res = await request(app)
      .post('/api/booking')
      .send({
        transcript: 'Indore',
        context: {
          equipment_type: 'harvester',
          timeframe: 'tomorrow morning',
          location: null
        }
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('confirmed');
    expect(res.body.booking.location).toBe('Indore');
    expect(res.body.booking.provider.owner_name).toBe('Suresh Patel');
  });

  test('POST /api/booking returns 400 on empty transcript', async () => {
    const res = await request(app).post('/api/booking').send({ transcript: '' });
    expect(res.statusCode).toBe(400);
    expect(res.body.status).toBe('error');
  });

  test('GET /api/bookings returns recent bookings for Trust Feed', async () => {
    const res = await request(app).get('/api/bookings');
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body.bookings)).toBe(true);
    expect(res.body.bookings.length).toBeGreaterThanOrEqual(3);
  });

  test('POST /api/wispr-flow returns structured intent JSON without secret keys', async () => {
    const res = await request(app)
      .post('/api/wispr-flow')
      .send({
        transcript: 'I need a 45 HP tractor tomorrow morning for my 2-acre field in Jaipur'
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.equipment_type).toBe('tractor');
    expect(res.body.timeframe).toBe('tomorrow morning');
    expect(res.body.location).toBe('Jaipur');
    expect(res.body.acres).toBe(2);
    expect(res.body.provider).toBe('local_dynamic_nlu');
  });

  test('PATCH /api/bookings/:id/status transitions owner request state with ETA', async () => {
    const listRes = await request(app).get('/api/bookings');
    const firstId = listRes.body.bookings[0].id;

    const acceptRes = await request(app)
      .patch(`/api/bookings/${firstId}/status`)
      .send({ status: 'accepted', eta_minutes: 10 });

    expect(acceptRes.statusCode).toBe(200);
    expect(acceptRes.body.booking.status).toBe('accepted');
    expect(acceptRes.body.booking.eta_minutes).toBe(10);
  });

  test('POST /api/partners/auth signs in existing partner and registers new partner', async () => {
    const loginRes = await request(app)
      .post('/api/partners/auth')
      .send({ phone_number: '+91-9876543210' });

    expect(loginRes.statusCode).toBe(200);
    expect(loginRes.body.partner.owner_name).toBe('Ravi Kumar');
    expect(loginRes.body.is_new).toBe(false);

    const signupRes = await request(app)
      .post('/api/partners/auth')
      .send({
        owner_name: 'Venkat Rao',
        phone_number: '+91-9888877777',
        equipment_type: 'tractor',
        location_zone: 'Tenali',
        hourly_rate: 700
      });

    expect(signupRes.statusCode).toBe(201);
    expect(signupRes.body.partner.owner_name).toBe('Venkat Rao');
    expect(signupRes.body.is_new).toBe(true);
  });

  test('Analyzes cheapest seller & prescribed area cost, then confirms on time/hours reply', async () => {
    const step1 = await request(app)
      .post('/api/booking')
      .send({
        transcript: 'I want cilti for 2 acre paddy',
        autoLocation: 'Lucknow'
      });

    expect(step1.statusCode).toBe(200);
    expect(step1.body.status).toBe('incomplete');
    expect(step1.body.missing).toContain('timeframe');
    expect(step1.body.deal_analysis.owner_name).toBe('Ramesh Yadav');
    expect(step1.body.deal_analysis.prescribed_hours).toBe(3);
    expect(step1.body.deal_analysis.estimated_cost).toBe(1500);

    const step2 = await request(app)
      .post('/api/booking')
      .send({
        transcript: 'tomorrow morning for 4 hours',
        context: step1.body.extracted
      });

    expect(step2.statusCode).toBe(200);
    expect(step2.body.status).toBe('confirmed');
    expect(step2.body.booking.estimated_cost).toBe(2000);
    expect(step2.body.booking.duration_minutes).toBe(240);
    expect(step2.body.booking.provider.owner_name).toBe('Ramesh Yadav');
  });

  test('Calculates exact cost for minute-based duration requests', async () => {
    const res = await request(app)
      .post('/api/booking')
      .send({
        transcript: 'I want a tractor tomorrow morning for 30 minutes in Pune'
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('confirmed');
    expect(res.body.booking.duration_minutes).toBe(30);
    expect(res.body.booking.estimated_cost).toBe(325); // Ravi Kumar ₹650/hr in Pune * 0.5 hr
  });
});
