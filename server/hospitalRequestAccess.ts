import type { HospitalRecord } from '../src/types/hospital.ts';
import type { EmergencyRequest } from '../src/types/blood.ts';

type RequestHospitalFields = Pick<EmergencyRequest, 'hospitalId' | 'hospitalOrgId' | 'hospitalName'>;
type HospitalIdentity = Pick<HospitalRecord, 'id' | 'officialName'>;

export function requestTargetsHospital(
  request: RequestHospitalFields,
  hospital: HospitalIdentity,
  knownHospitals: HospitalIdentity[]
): boolean {
  const hospitalRefs = [request.hospitalId, request.hospitalOrgId].filter(
    (id): id is string => typeof id === 'string' && id.trim().length > 0
  );
  if (hospitalRefs.length > 0) {
    return hospitalRefs.every((id) => id === hospital.id);
  }

  const requestName =
    typeof request.hospitalName === 'string' ? request.hospitalName.trim().toLowerCase() : '';
  if (!requestName) return false;

  const matchingHospitals = knownHospitals.filter(
    (candidate) => candidate.officialName.trim().toLowerCase() === requestName
  );
  return matchingHospitals.length === 1 && matchingHospitals[0].id === hospital.id;
}
