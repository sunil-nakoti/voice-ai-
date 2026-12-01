const request = require('supertest');
const express = require('express');
const { handleIncomingSms } = require('../../controllers/twilioController');

jest.mock('../../models/Debtor');
const Debtor = require('../../models/Debtor');

describe('SMS Opt-Out Integration (TCPA)', () => {
    let app;

    beforeAll(() => {
        app = express();
        app.use(express.json());
        app.use(express.urlencoded({ extended: true }));
        // Using mock route without webhook validation for test
        app.post('/api/twilio/incoming-sms', handleIncomingSms);
    });

    it('should correctly flag debtor as opted out and halt future SMS on STOP', async () => {
        // Mock debtor
        const mockDebtor = {
            fullname: 'Test User',
            accountnumber: '123',
            phone1: '+15551234567',
            smsOptOut: false,
            interactionHistory: [],
            save: jest.fn().mockResolvedValue(true)
        };
        Debtor.findOne.mockResolvedValue(mockDebtor);

        // Send STOP
        const response = await request(app)
            .post('/api/twilio/incoming-sms')
            .send({
                From: '+15551234567',
                To: '+15559998888',
                Body: 'STOP',
                MessageSid: 'SM123'
            });

        expect(response.status).toBe(200);
        expect(mockDebtor.smsOptOut).toBe(true);
        expect(mockDebtor.status).toBe('Cease and Desist');
        expect(mockDebtor.save).toHaveBeenCalled();
        expect(mockDebtor.interactionHistory[0].content).toContain('OPT OUT RECEIVED');
    });
});
