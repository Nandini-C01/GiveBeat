import assert from 'node:assert/strict';
import test from 'node:test';
import { requestTargetsHospital } from './hospitalRequestAccess.ts';

const hospitalA = { id: 'hospital-a', officialName: 'North General Hospital' };
const hospitalB = { id: 'hospital-b', officialName: 'South Medical Center' };
const knownHospitals = [hospitalA, hospitalB];

test('each hospital list contains only requests linked to that hospital', () => {
  const requests = [
    { id: 'request-a', hospitalOrgId: hospitalA.id, hospitalName: hospitalA.officialName },
    { id: 'request-b', hospitalOrgId: hospitalB.id, hospitalName: hospitalB.officialName },
  ];
  assert.equal(
    requests.filter((request) => requestTargetsHospital(request, hospitalA, knownHospitals)).map((r) => r.id).join(','),
    'request-a'
  );
  assert.equal(
    requests.filter((request) => requestTargetsHospital(request, hospitalB, knownHospitals)).map((r) => r.id).join(','),
    'request-b'
  );
});

test('legacy requests match only an unambiguous official hospital name', () => {
  assert.equal(
    requestTargetsHospital({ hospitalName: ' north general hospital ' }, hospitalA, knownHospitals),
    true
  );
  assert.equal(
    requestTargetsHospital({ hospitalName: hospitalB.officialName }, hospitalA, knownHospitals),
    false
  );
  assert.equal(
    requestTargetsHospital(
      { hospitalName: hospitalA.officialName },
      hospitalA,
      [...knownHospitals, { id: 'hospital-a-duplicate', officialName: hospitalA.officialName }]
    ),
    false
  );
  assert.equal(
    requestTargetsHospital({ hospitalName: hospitalA.officialName }, hospitalB, knownHospitals),
    false
  );
});

test('an explicit foreign hospital ID cannot be overridden by a matching name', () => {
  assert.equal(
    requestTargetsHospital(
      { hospitalId: hospitalB.id, hospitalName: hospitalA.officialName },
      hospitalA,
      knownHospitals
    ),
    false
  );
});
