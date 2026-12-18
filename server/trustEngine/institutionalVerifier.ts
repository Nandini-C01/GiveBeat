import type {
  InstitutionalVerificationResult,
} from '../../src/types/trustEngine.ts';
import type { BloodCampRecord, OrganizationRecord, OrganizationType } from '../../src/types/organization.ts';
import type { OrgApplicationRecord } from '../donorPersonalStore.ts';

export interface RegistryLookupQuery {
  authorityType: InstitutionalVerificationResult['authorityType'];
  registryId: string;
  registryName: string;
  entityName: string;
  organizationType: OrganizationType | string;
  registrationNumber: string;
  city?: string;
  state?: string;
  licenseNumber?: string;
}

export interface InstitutionalRegistryProvider {
  lookup(query: RegistryLookupQuery): Promise<InstitutionalVerificationResult>;
  getSourceStatus(): Array<{
    id: string;
    name: string;
    available: boolean;
    mode: 'live_api' | 'configured' | 'unavailable';
    detail: string;
  }>;
}

function getEndpointForAuthority(authorityType: InstitutionalVerificationResult['authorityType']): string | null {
  switch (authorityType) {
    case 'clinical_establishments':
      return process.env.CLINICAL_EST_REGISTRY_URL?.trim() || null;
    case 'cdsco_blood_bank':
      return process.env.CDSCO_REGISTRY_URL?.trim() || null;
    case 'ngo_darpan':
      return process.env.NGO_DARPAN_REGISTRY_URL?.trim() || null;
    case 'society_registrar':
    case 'mca_corporate':
      return process.env.SOCIETY_MCA_REGISTRY_URL?.trim() || null;
    default:
      return null;
  }
}

function isSafeExternalHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Default Live HTTP Registry Adapter:
 * Queries configured authoritative endpoints via fetch when env vars are provided.
 * If unconfigured or unreachable, NEVER invents verification results — returns status='unavailable'.
 */
export class EnvHttpRegistryProvider implements InstitutionalRegistryProvider {
  async lookup(query: RegistryLookupQuery): Promise<InstitutionalVerificationResult> {
    const checkedAt = new Date().toISOString();
    const endpoint = getEndpointForAuthority(query.authorityType);

    if (!endpoint || !isSafeExternalHttpUrl(endpoint)) {
      return {
        registryId: query.registryId,
        registryName: query.registryName,
        authorityType: query.authorityType,
        sourceMode: 'unavailable',
        available: false,
        status: 'unavailable',
        checkedAt,
        registrationNumberChecked: query.registrationNumber,
        notes: `${query.registryName} API is not configured or unavailable. Independent institutional check remains pending manual verification.`,
      };
    }

    try {
      const url = new URL(endpoint);
      url.searchParams.set('regNo', query.registrationNumber);
      url.searchParams.set('name', query.entityName);
      if (query.state) url.searchParams.set('state', query.state);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const resp = await fetch(url.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!resp.ok) {
        return {
          registryId: query.registryId,
          registryName: query.registryName,
          authorityType: query.authorityType,
          sourceMode: 'live_api',
          available: false,
          status: 'unavailable',
          checkedAt,
          registrationNumberChecked: query.registrationNumber,
          notes: `${query.registryName} returned HTTP ${resp.status}. Keeping check pending for manual review.`,
        };
      }

      const data = (await resp.json()) as Record<string, unknown>;
      const status =
        data.status === 'verified' ||
        data.status === 'mismatch' ||
        data.status === 'expired' ||
        data.status === 'not_found' ||
        data.status === 'pending'
          ? data.status
          : 'unavailable';

      return {
        registryId: query.registryId,
        registryName: query.registryName,
        authorityType: query.authorityType,
        sourceMode: 'live_api',
        available: status !== 'unavailable',
        status,
        checkedAt,
        registrationNumberChecked: query.registrationNumber,
        entityNameMatched: typeof data.entityNameMatched === 'boolean' ? data.entityNameMatched : undefined,
        addressMatched: typeof data.addressMatched === 'boolean' ? data.addressMatched : undefined,
        licenseValid: typeof data.licenseValid === 'boolean' ? data.licenseValid : undefined,
        licenseTypeVerified:
          typeof data.licenseTypeVerified === 'string' ? data.licenseTypeVerified : undefined,
        evidenceRef: typeof data.evidenceRef === 'string' ? data.evidenceRef : undefined,
        notes: typeof data.notes === 'string' ? data.notes : `Verified response from ${query.registryName}.`,
      };
    } catch (err) {
      return {
        registryId: query.registryId,
        registryName: query.registryName,
        authorityType: query.authorityType,
        sourceMode: 'live_api',
        available: false,
        status: 'unavailable',
        checkedAt,
        registrationNumberChecked: query.registrationNumber,
        notes: `${query.registryName} lookup failed (${err instanceof Error ? err.message : 'network error'}). Check remains pending.`,
      };
    }
  }

  getSourceStatus() {
    const defs = [
      {
        id: 'reg-clinical-est',
        name: 'Clinical Establishments / State KPME Registry',
        envVar: 'CLINICAL_EST_REGISTRY_URL',
      },
      {
        id: 'reg-cdsco-bb',
        name: 'CDSCO / State FDA Form 28-C Blood Bank Registry',
        envVar: 'CDSCO_REGISTRY_URL',
      },
      {
        id: 'reg-ngo-darpan',
        name: 'NITI Aayog NGO Darpan Registry',
        envVar: 'NGO_DARPAN_REGISTRY_URL',
      },
      {
        id: 'reg-society-mca',
        name: 'Registrar of Societies / MCA Registry',
        envVar: 'SOCIETY_MCA_REGISTRY_URL',
      },
    ];
    return defs.map((d) => {
      const configuredUrl = process.env[d.envVar]?.trim();
      const valid = Boolean(configuredUrl && isSafeExternalHttpUrl(configuredUrl));
      return {
        id: d.id,
        name: d.name,
        available: valid,
        mode: valid ? ('live_api' as const) : ('unavailable' as const),
        detail: valid
          ? `Live registry endpoint configured (${d.envVar}).`
          : `Unconfigured (${d.envVar} empty): escalates verification checks safely to human review.`,
      };
    });
  }
}

let activeRegistryProvider: InstitutionalRegistryProvider = new EnvHttpRegistryProvider();

export function setInstitutionalRegistryProviderForTest(
  provider: InstitutionalRegistryProvider | null
): void {
  activeRegistryProvider = provider || new EnvHttpRegistryProvider();
}

export function getInstitutionalSourceAvailability() {
  return activeRegistryProvider.getSourceStatus();
}

export async function verifyHospitalAgainstRegistries(
  hospital: Pick<
    import('../../src/types/hospital.ts').HospitalRecord,
    'officialName' | 'facilityType' | 'registrationNumber' | 'bloodBankLicenseNumber' | 'hasInHouseBloodBank' | 'city' | 'state'
  >
): Promise<InstitutionalVerificationResult[]> {
  const results: InstitutionalVerificationResult[] = [];
  const fType = hospital.facilityType;

  if (fType === 'Licensed Blood Bank') {
    results.push(
      await activeRegistryProvider.lookup({
        authorityType: 'cdsco_blood_bank',
        registryId: 'reg-cdsco-bb',
        registryName: 'CDSCO / State FDA Blood Bank Licensing Registry (Form 28-C / 26-G)',
        entityName: hospital.officialName,
        organizationType: fType,
        registrationNumber: hospital.bloodBankLicenseNumber || hospital.registrationNumber,
        city: hospital.city,
        state: hospital.state,
        licenseNumber: hospital.bloodBankLicenseNumber || hospital.registrationNumber,
      })
    );
  } else {
    results.push(
      await activeRegistryProvider.lookup({
        authorityType: 'clinical_establishments',
        registryId: 'reg-clinical-est',
        registryName: 'State Clinical Establishments / Health Authority Registry',
        entityName: hospital.officialName,
        organizationType: fType,
        registrationNumber: hospital.registrationNumber,
        city: hospital.city,
        state: hospital.state,
      })
    );

    if (hospital.hasInHouseBloodBank || hospital.bloodBankLicenseNumber) {
      results.push(
        await activeRegistryProvider.lookup({
          authorityType: 'cdsco_blood_bank',
          registryId: 'reg-cdsco-bb',
          registryName: 'CDSCO / State FDA Blood Bank Licensing Registry (Form 28-C / 26-G)',
          entityName: `${hospital.officialName} Blood Center`,
          organizationType: 'Licensed Blood Bank',
          registrationNumber: hospital.bloodBankLicenseNumber || hospital.registrationNumber,
          city: hospital.city,
          state: hospital.state,
          licenseNumber: hospital.bloodBankLicenseNumber,
        })
      );
    }
  }

  return results;
}

export async function verifyOrganizationAgainstRegistries(
  org: Pick<
    OrganizationRecord,
    | 'officialName'
    | 'organizationType'
    | 'registrationNumber'
    | 'city'
    | 'state'
    | 'participatingBloodBankName'
    | 'participatingBloodBankLicense'
  >
): Promise<InstitutionalVerificationResult[]> {
  const results: InstitutionalVerificationResult[] = [];
  const orgType = org.organizationType;

  if (orgType === 'NGO' || orgType === 'Charitable Organization') {
    results.push(
      await activeRegistryProvider.lookup({
        authorityType: 'ngo_darpan',
        registryId: 'reg-ngo-darpan',
        registryName: 'NITI Aayog NGO Darpan & Voluntary Entity Registry',
        entityName: org.officialName,
        organizationType: orgType,
        registrationNumber: org.registrationNumber,
        city: org.city,
        state: org.state,
      })
    );
  } else {
    results.push(
      await activeRegistryProvider.lookup({
        authorityType: 'society_registrar',
        registryId: 'reg-society-mca',
        registryName: 'Registrar of Societies / Campus Charter & Community Registry',
        entityName: org.officialName,
        organizationType: orgType,
        registrationNumber: org.registrationNumber,
        city: org.city,
        state: org.state,
      })
    );
  }

  return results;
}

export async function verifyOrgApplicationAgainstRegistries(
  app: OrgApplicationRecord
): Promise<InstitutionalVerificationResult[]> {
  return verifyOrganizationAgainstRegistries({
    officialName: app.officialName,
    organizationType: app.organizationType,
    registrationNumber: app.registrationNumber,
    city: app.city,
    state: app.state,
  });
}

export async function verifyCampBloodBankLicense(
  camp: BloodCampRecord,
  parentOrg: OrganizationRecord | undefined,
  partnerHospital?: import('../../src/types/hospital.ts').HospitalRecord
): Promise<InstitutionalVerificationResult[]> {
  const results: InstitutionalVerificationResult[] = [];
  if (parentOrg) {
    results.push({
      registryId: 'internal-parent-org',
      registryName: 'Give Beat Approved Community Organization Ledger',
      authorityType: 'hospital_affiliation_check',
      sourceMode: 'configured_registry',
      available: true,
      status: parentOrg.status === 'Approved' ? 'verified' : 'not_found',
      checkedAt: new Date().toISOString(),
      registrationNumberChecked: parentOrg.registrationNumber,
      entityNameMatched: true,
      licenseValid: parentOrg.status === 'Approved',
      notes:
        parentOrg.status === 'Approved'
          ? `Parent community organization "${parentOrg.officialName}" holds Approved status.`
          : `Parent community organization status is "${parentOrg.status}" (camps blocked until Approved).`,
    });
  }

  if (partnerHospital) {
    results.push({
      registryId: 'internal-medical-partner',
      registryName: 'Give Beat Verified Hospital / Blood Bank Partner Directory',
      authorityType: 'hospital_affiliation_check',
      sourceMode: 'configured_registry',
      available: true,
      status:
        partnerHospital.status === 'Approved' &&
        (partnerHospital.facilityType === 'Licensed Blood Bank' || partnerHospital.hasInHouseBloodBank)
          ? 'verified'
          : 'pending',
      checkedAt: new Date().toISOString(),
      registrationNumberChecked: partnerHospital.bloodBankLicenseNumber || partnerHospital.registrationNumber,
      entityNameMatched: true,
      licenseValid: partnerHospital.status === 'Approved',
      notes:
        partnerHospital.status === 'Approved'
          ? `Medical partner "${partnerHospital.officialName}" is an Approved ${partnerHospital.facilityType}.`
          : `Medical partner "${partnerHospital.officialName}" has status "${partnerHospital.status}".`,
    });
  }

  results.push(
    await activeRegistryProvider.lookup({
      authorityType: 'cdsco_blood_bank',
      registryId: 'reg-cdsco-bb',
      registryName: 'CDSCO / State FDA Blood Bank Licensing Registry (Supervising Blood Center)',
      entityName: camp.participatingBloodBank,
      organizationType: 'Licensed Blood Bank',
      registrationNumber: camp.bloodBankLicenseDetails,
      city: camp.city,
      state: camp.state,
      licenseNumber: camp.bloodBankLicenseDetails,
    })
  );

  return results;
}
