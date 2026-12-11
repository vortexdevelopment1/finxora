import { ROLES } from '../constants/permissions';
import { emptyReturn } from '../taxEngine/returnModel';
import { buildDefaultAdminRoles } from './admin/staffRoleService';
import * as blobStore from './blobStore';
import * as db from './db';
import { DEFAULT_PLANS, getPlanLimits } from './plans';

async function seedSampleForm16Blobs(specs) {
  try {
    const { generateSampleForm16Blob } = await import('./import/sampleForm16Pdf');
    await Promise.all(
      specs.map((spec) => {
        const blob = generateSampleForm16Blob({
          employerName: spec.employerName,
          employerTan: spec.employerTan,
          employeePan: spec.client.pan,
          employeeName: spec.client.name,
          grossSalary: spec.grossSalary,
          totalTds: spec.totalTds,
        });
        return blobStore.putBlob(spec.blobKey, blob).catch(() => {});
      })
    );
  } catch {
    // Ignore blob seeding errors in environments without PDF/IndexedDB support
  }
}

function buildSeedClientsForTenant(tenantId, usersForTenant, prefixChar) {
  const now = new Date().toISOString();
  const templates = [
    { name: 'Ramesh Agarwal', status: 'Individual', pan4: 'P', panEnd: '1101A', group: 'Agarwal Family', res: 'Resident', state: 'Maharashtra', pin: '400001', consent: 'Active', ay25Status: 'Verified' },
    { name: 'Sunita Agarwal', status: 'Individual', pan4: 'P', panEnd: '1102B', group: 'Agarwal Family', res: 'Resident', state: 'Maharashtra', pin: '400001', consent: 'Active', ay25Status: 'Processed' },
    { name: 'Ramesh Agarwal HUF', status: 'HUF', pan4: 'H', panEnd: '1103C', group: 'Agarwal Family', res: 'Resident', state: 'Maharashtra', pin: '400001', consent: 'Pending', ay25Status: 'In Review' },
    { name: 'Agarwal Hardware & Co', status: 'Firm', pan4: 'F', panEnd: '1104D', group: 'Agarwal Family', res: 'Resident', state: 'Maharashtra', pin: '400002', consent: 'Active', ay25Status: 'Filed' },
    { name: 'Neha Kapoor', status: 'Individual', pan4: 'P', panEnd: '2201E', group: 'Kapoor Group', res: 'Resident', state: 'Delhi', pin: '110001', consent: 'Active', ay25Status: 'Verified' },
    { name: 'Arjun Kapoor', status: 'Individual', pan4: 'P', panEnd: '2202F', group: 'Kapoor Group', res: 'RNOR', state: 'Delhi', pin: '110001', consent: 'Active', ay25Status: 'Draft' },
    { name: 'Kapoor Logistics LLP', status: 'LLP', pan4: 'F', panEnd: '2203G', group: 'Kapoor Group', res: 'Resident', state: 'Delhi', pin: '110020', consent: 'Active', ay25Status: 'Approved' },
    { name: 'Zenith Precision Pvt Ltd', status: 'Company', pan4: 'C', panEnd: '3301H', group: 'Corporate Retainer', res: 'Resident', state: 'Karnataka', pin: '560001', consent: 'Active', ay25Status: 'Processed' },
    { name: 'Seva Welfare Foundation', status: 'Trust', pan4: 'T', panEnd: '4401J', group: 'NGO & Trusts', res: 'Resident', state: 'Gujarat', pin: '380009', consent: 'Pending', ay25Status: 'In Review' },
    { name: 'Shree Ganesh Traders AOP', status: 'AOP/BOI', pan4: 'A', panEnd: '5501K', group: 'Retail Traders', res: 'Resident', state: 'Rajasthan', pin: '302001', consent: 'Not Requested', ay25Status: null },
    { name: 'Deepak Nair', status: 'Individual', pan4: 'P', panEnd: '6601L', group: '', res: 'Non-resident', state: 'Kerala', pin: '682001', consent: 'Active', ay25Status: 'Defective' },
    { name: 'Meera Iyer', status: 'Individual', pan4: 'P', panEnd: '6602M', group: '', res: 'Resident', state: 'Tamil Nadu', pin: '600001', consent: 'Active', ay25Status: 'Verified' },
    { name: 'Kunal Deshmukh', status: 'Individual', pan4: 'P', panEnd: '6603N', group: '', res: 'Resident', state: 'Maharashtra', pin: '411001', consent: 'Active', ay25Status: 'Filed' },
    { name: 'Deshmukh Family HUF', status: 'HUF', pan4: 'H', panEnd: '6604P', group: '', res: 'Resident', state: 'Maharashtra', pin: '411001', consent: 'Pending', ay25Status: null },
    { name: 'Apex Medtech Pvt Ltd', status: 'Company', pan4: 'C', panEnd: '7701Q', group: 'Corporate Retainer', res: 'Resident', state: 'Telangana', pin: '500081', consent: 'Active', ay25Status: 'Verified' },
    { name: 'Bajaj Textiles & Sons', status: 'Firm', pan4: 'F', panEnd: '8801R', group: 'Retail Traders', res: 'Resident', state: 'Gujarat', pin: '395002', consent: 'Active', ay25Status: 'Processed' },
    { name: 'Pooja Malhotra', status: 'Individual', pan4: 'P', panEnd: '9901S', group: 'Kapoor Group', res: 'Resident', state: 'Haryana', pin: '122002', consent: 'Active', ay25Status: 'Draft' },
    { name: 'Navjeevan Charitable Trust', status: 'Trust', pan4: 'T', panEnd: '9902T', group: 'NGO & Trusts', res: 'Resident', state: 'Maharashtra', pin: '400050', consent: 'Not Requested', ay25Status: null },
  ];

  const banks = [
    { bank: 'HDFC Bank', ifsc: 'HDFC0000240', type: 'Savings' },
    { bank: 'ICICI Bank', ifsc: 'ICIC0000042', type: 'Current' },
    { bank: 'State Bank of India', ifsc: 'SBIN0000300', type: 'Savings' },
  ];

  return templates.map((t, idx) => {
    const assignee = usersForTenant[idx % usersForTenant.length];
    const pan = `${prefixChar}BC${t.pan4}A${t.panEnd}`;
    const mobileBase = tenantId === 'tenant_sharma' ? 9820010000 : 9811020000;
    const primaryBank = banks[idx % banks.length];
    const secondaryBank = banks[(idx + 1) % banks.length];

    const history = [
      {
        assessmentYear: 'AY 2024-25',
        itrForm: t.status === 'Company' ? 'ITR-6' : t.status === 'Firm' || t.status === 'LLP' ? 'ITR-5' : 'ITR-1',
        ackNumber: `491820${idx + 10}24001`,
        filedDate: '2024-07-28',
        status: 'Processed',
      },
    ];

    if (t.ay25Status) {
      history.unshift({
        assessmentYear: 'AY 2025-26',
        itrForm: t.status === 'Company' ? 'ITR-6' : t.status === 'Firm' || t.status === 'LLP' ? 'ITR-5' : 'ITR-2',
        ackNumber: ['Filed', 'Verified', 'Processed', 'Defective'].includes(t.ay25Status)
          ? `582910${idx + 10}25009`
          : '',
        filedDate: ['Filed', 'Verified', 'Processed', 'Defective'].includes(t.ay25Status)
          ? '2025-07-24'
          : '',
        status: t.ay25Status,
      });
    }

    return {
      id: `cli_${tenantId}_${idx + 1}`,
      tenantId,
      pan,
      name: t.name,
      status: t.status,
      dobOrIncorporation: t.status === 'Company' || t.status === 'Firm' || t.status === 'LLP' ? '2016-04-12' : '1986-08-19',
      residentialStatus: t.res,
      mobile: String(mobileBase + idx),
      email: `${t.name.toLowerCase().replace(/[^a-z0-9]/g, '.').replace(/\.+/g, '.')}@example.in`,
      address: {
        line1: `${10 + idx} MG Road, Suite ${idx + 1}`,
        city: t.state === 'Maharashtra' ? 'Mumbai' : t.state === 'Delhi' ? 'New Delhi' : 'Bengaluru',
        state: t.state,
        pin: t.pin,
      },
      aadhaarLinked: t.status === 'Individual' ? idx % 6 !== 0 : null,
      group: t.group,
      assignedTo: assignee.id,
      notes: idx % 3 === 0 ? 'Prefill & AIS reconciliation pending client confirmation.' : '',
      portalUserId: pan,
      portalPasswordEnc: `enc_fallback:${btoa(`TaxPass@${100 + idx}`)}`,
      eriConsent: t.consent,
      bankAccounts: [
        {
          id: `bnk_${tenantId}_${idx}_1`,
          bank: primaryBank.bank,
          accountNo: `50100293${1000 + idx}`,
          IFSC: primaryBank.ifsc,
          type: primaryBank.type,
          isRefundAccount: true,
        },
        ...(idx % 2 === 0
          ? [
              {
                id: `bnk_${tenantId}_${idx}_2`,
                bank: secondaryBank.bank,
                accountNo: `00420105${2000 + idx}`,
                IFSC: secondaryBank.ifsc,
                type: secondaryBank.type,
                isRefundAccount: false,
              },
            ]
          : []),
      ],
      returnHistory: history,
      createdAt: now,
      updatedAt: now,
    };
  });
}

export function seedDatabase() {
  const now = new Date().toISOString();
  const trialEndsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  const proExpiresAt = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString();
  const proPlan = getPlanLimits('Professional');

  const tenants = [
    {
      id: 'tenant_sharma',
      firmName: 'Sharma & Associates',
      pan: 'AABFS1234K',
      state: 'Maharashtra',
      address: '214 Fort Chambers, Mumbai 400001',
      gstin: '',
      plan: proPlan.name,
      memberLimit: proPlan.memberLimit,
      clientLimit: proPlan.clientLimit,
      storageLimitBytes: proPlan.storageLimitBytes,
      subscriptionStartAt: now,
      subscriptionExpiresAt: proExpiresAt,
      trialEndsAt: null,
      autoRenew: false,
      convertedFromLeadId: 'LD-1005',
      referralCode: 'REF-SHARMA',
      referredBy: null,
      firstPaidDiscountUsed: false,
      overrides: {},
      settings: {
        reviewerCanViewCredentials: false,
        staffCanFileReturns: false,
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tenant_mehta',
      firmName: 'Mehta Tax Consultants',
      pan: 'AABFM5678L',
      state: 'Gujarat',
      address: '501 Navrangpura, Ahmedabad 380009',
      gstin: '',
      plan: proPlan.name,
      memberLimit: proPlan.memberLimit,
      clientLimit: proPlan.clientLimit,
      storageLimitBytes: proPlan.storageLimitBytes,
      subscriptionStartAt: now,
      subscriptionExpiresAt: proExpiresAt,
      trialEndsAt: null,
      autoRenew: false,
      convertedFromLeadId: 'LD-1006',
      referralCode: 'REF-MEHTA',
      referredBy: null,
      firstPaidDiscountUsed: false,
      overrides: {},
      settings: {
        reviewerCanViewCredentials: true,
        staffCanFileReturns: false,
      },
      createdAt: now,
      updatedAt: now,
    },
  ];

  const users = [
    {
      id: 'usr_sharma_owner',
      tenantId: 'tenant_sharma',
      portal: 'filer',
      name: 'Rajesh Sharma',
      email: 'rajesh@sharmaca.in',
      mobile: '9876543210',
      password: 'Demo@123',
      role: ROLES.OWNER,
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: now,
    },
    {
      id: 'usr_sharma_reviewer',
      tenantId: 'tenant_sharma',
      portal: 'filer',
      name: 'Priya Nair',
      email: 'priya@sharmaca.in',
      mobile: '9876543211',
      password: 'Demo@123',
      role: ROLES.REVIEWER,
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: now,
    },
    {
      id: 'usr_sharma_staff',
      tenantId: 'tenant_sharma',
      portal: 'filer',
      name: 'Amit Verma',
      email: 'amit@sharmaca.in',
      mobile: '9876543212',
      password: 'Demo@123',
      role: ROLES.STAFF,
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: null,
    },
    {
      id: 'usr_mehta_owner',
      tenantId: 'tenant_mehta',
      portal: 'filer',
      name: 'Vikram Mehta',
      email: 'vikram@mehtatax.in',
      mobile: '9811122230',
      password: 'Demo@123',
      role: ROLES.OWNER,
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: now,
    },
    {
      id: 'usr_mehta_reviewer',
      tenantId: 'tenant_mehta',
      portal: 'filer',
      name: 'Sneha Kulkarni',
      email: 'sneha@mehtatax.in',
      mobile: '9811122231',
      password: 'Demo@123',
      role: ROLES.REVIEWER,
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: null,
    },
    {
      id: 'usr_mehta_staff',
      tenantId: 'tenant_mehta',
      portal: 'filer',
      name: 'Karan Joshi',
      email: 'karan@mehtatax.in',
      mobile: '9811122232',
      password: 'Demo@123',
      role: ROLES.STAFF,
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: null,
    },
    {
      id: 'usr_enreta_admin',
      tenantId: null,
      portal: 'admin',
      name: 'Enreta Super Admin',
      email: 'admin@enreta.in',
      mobile: '9900011122',
      password: 'Demo@123',
      role: ROLES.SUPER_ADMIN,
      adminRoles: ['role_super_admin'],
      team: 'Executive',
      reportingManager: '',
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: now,
    },
    {
      id: 'usr_enreta_ops',
      tenantId: null,
      portal: 'admin',
      name: 'Asha Menon (Ops Mgr)',
      email: 'asha.ops@enreta.in',
      mobile: '9900011123',
      password: 'Demo@123',
      role: 'Admin/Operations Manager',
      adminRoles: ['role_ops_manager'],
      team: 'Operations',
      reportingManager: 'Enreta Super Admin',
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: now,
    },
    {
      id: 'usr_enreta_sales_mgr',
      tenantId: null,
      portal: 'admin',
      name: 'Rohan Joshi (Sales Mgr)',
      email: 'rohan.sales@enreta.in',
      mobile: '9900011124',
      password: 'Demo@123',
      role: 'Sales Manager',
      adminRoles: ['role_sales_manager'],
      team: 'Sales',
      reportingManager: 'Asha Menon (Ops Mgr)',
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: null,
    },
    {
      id: 'usr_enreta_sales_exec',
      tenantId: null,
      portal: 'admin',
      name: 'Kavita Rao (Sales Exec)',
      email: 'kavita.sales@enreta.in',
      mobile: '9900011125',
      password: 'Demo@123',
      role: 'Sales Executive',
      adminRoles: ['role_sales_exec'],
      team: 'Sales',
      reportingManager: 'Rohan Joshi (Sales Mgr)',
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: null,
    },
    {
      id: 'usr_enreta_sales_exec2',
      tenantId: null,
      portal: 'admin',
      name: 'Sandeep Kulkarni (Sales Exec)',
      email: 'sandeep.sales@enreta.in',
      mobile: '9900011134',
      password: 'Demo@123',
      role: 'Sales Executive',
      adminRoles: ['role_sales_exec'],
      team: 'Sales',
      reportingManager: 'Rohan Joshi (Sales Mgr)',
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: null,
    },
    {
      id: 'usr_enreta_support_mgr',
      tenantId: null,
      portal: 'admin',
      name: 'Suresh Iyer (Support Mgr)',
      email: 'suresh.sup@enreta.in',
      mobile: '9900011126',
      password: 'Demo@123',
      role: 'Support Manager',
      adminRoles: ['role_support_manager'],
      team: 'Support',
      reportingManager: 'Asha Menon (Ops Mgr)',
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: null,
    },
    {
      id: 'usr_enreta_support_agent',
      tenantId: null,
      portal: 'admin',
      name: 'Divya Pillai (Support)',
      email: 'divya.sup@enreta.in',
      mobile: '9900011127',
      password: 'Demo@123',
      role: 'Support Agent',
      adminRoles: ['role_support_agent'],
      team: 'Support',
      supportTeam: 'L1',
      reportingManager: 'Suresh Iyer (Support Mgr)',
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: null,
    },
    {
      id: 'usr_enreta_support_agent2',
      tenantId: null,
      portal: 'admin',
      name: 'Arjun Nair (Support)',
      email: 'arjun.sup@enreta.in',
      mobile: '9900011133',
      password: 'Demo@123',
      role: 'Support Agent',
      adminRoles: ['role_support_agent'],
      team: 'Support',
      supportTeam: 'L1',
      reportingManager: 'Suresh Iyer (Support Mgr)',
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: null,
    },
    {
      id: 'usr_enreta_cs',
      tenantId: null,
      portal: 'admin',
      name: 'Nikhil Verma (Onboarding)',
      email: 'nikhil.cs@enreta.in',
      mobile: '9900011128',
      password: 'Demo@123',
      role: 'Onboarding/Customer Success',
      adminRoles: ['role_onboarding'],
      team: 'Customer Success',
      reportingManager: 'Asha Menon (Ops Mgr)',
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: null,
    },
    {
      id: 'usr_enreta_finance',
      tenantId: null,
      portal: 'admin',
      name: 'Meena Shah (Finance)',
      email: 'meena.fin@enreta.in',
      mobile: '9900011129',
      password: 'Demo@123',
      role: 'Finance/Accounts',
      adminRoles: ['role_finance'],
      team: 'Finance',
      supportTeam: 'Billing',
      reportingManager: 'Enreta Super Admin',
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: null,
    },
    {
      id: 'usr_enreta_tax',
      tenantId: null,
      portal: 'admin',
      name: 'CA Siddharth (Tax Content)',
      email: 'siddharth.tax@enreta.in',
      mobile: '9900011130',
      password: 'Demo@123',
      role: 'Tax Content & Compliance',
      adminRoles: ['role_tax_content'],
      team: 'Compliance',
      reportingManager: 'Enreta Super Admin',
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: null,
    },
    {
      id: 'usr_enreta_marketing',
      tenantId: null,
      portal: 'admin',
      name: 'Pooja Bhatia (Marketing)',
      email: 'pooja.mkt@enreta.in',
      mobile: '9900011131',
      password: 'Demo@123',
      role: 'Marketing',
      adminRoles: ['role_marketing'],
      team: 'Marketing',
      reportingManager: 'Rohan Joshi (Sales Mgr)',
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: null,
    },
    {
      id: 'usr_enreta_devops',
      tenantId: null,
      portal: 'admin',
      name: 'Arjun Dev (DevOps)',
      email: 'arjun.dev@enreta.in',
      mobile: '9900011132',
      password: 'Demo@123',
      role: 'Technical/DevOps',
      adminRoles: ['role_devops'],
      team: 'Engineering',
      reportingManager: 'Enreta Super Admin',
      status: 'Active',
      failedAttempts: 0,
      lockedUntil: null,
      tokenVersion: 1,
      lastLoginAt: null,
    },
  ];

  const sharmaClients = buildSeedClientsForTenant(
    'tenant_sharma',
    users.filter((u) => u.tenantId === 'tenant_sharma'),
    'A'
  );
  const mehtaClients = buildSeedClientsForTenant(
    'tenant_mehta',
    users.filter((u) => u.tenantId === 'tenant_mehta'),
    'M'
  );

  const buildSeedReturns = (tenantId, clientsList, usersList) => {
    const statuses = [
      'Draft',
      'Draft',
      'In Review',
      'In Review',
      'Approved',
      'Filed',
      'Verified',
      'Processed',
      'Defective',
    ];
    return statuses.map((st, idx) => {
      const client = clientsList[idx];
      const preparer = usersList[idx % usersList.length];
      const data = emptyReturn('AY 2025-26');
      data.taxpayer = { status: client.status, age: 36 + idx * 3, residentialStatus: client.residentialStatus };
      data.salary.gross = 950000 + idx * 120000;
      data.deductions.c80C = idx % 2 === 0 ? 150000 : 80000;
      data.deductions.d80D_self = 25000;
      data.taxesPaid.tds = 45000 + idx * 10000;

      return {
        id: `ret_${tenantId}_${idx + 1}`,
        tenantId,
        clientId: client.id,
        ay: 'AY 2025-26',
        itrForm: client.status === 'Company' ? 'ITR-6' : client.status === 'Firm' || client.status === 'LLP' ? 'ITR-5' : idx % 3 === 0 ? 'ITR-2' : 'ITR-1',
        returnType: 'Original',
        regime: 'auto',
        data,
        status: st,
        preparedBy: preparer.id,
        reviewedBy: ['Approved', 'Filed', 'Verified', 'Processed'].includes(st) ? usersList[1].id : null,
        approvedBy: ['Approved', 'Filed', 'Verified', 'Processed'].includes(st) ? usersList[0].id : null,
        comments:
          st === 'In Review'
            ? [{ id: `cmt_${idx}`, author: preparer.name, role: preparer.role, text: 'AIS matched, ready for review.', createdAt: now }]
            : [],
        statusHistory: [
          { status: 'Draft', by: preparer.name, at: now, note: 'Created return' },
          ...(st !== 'Draft' ? [{ status: st, by: usersList[0].name, at: now, note: `Status set to ${st}` }] : []),
        ],
        lockedBy: null,
        lockedByName: null,
        lockedByRole: null,
        lockedAt: null,
        createdAt: now,
        updatedAt: now,
      };
    });
  };

  const sharmaReturns = buildSeedReturns(
    'tenant_sharma',
    sharmaClients,
    users.filter((u) => u.tenantId === 'tenant_sharma')
  );
  const mehtaReturns = buildSeedReturns(
    'tenant_mehta',
    mehtaClients,
    users.filter((u) => u.tenantId === 'tenant_mehta')
  );

  const buildSeedNotices = (tenantId, clientsList, usersList) => {
    const dayMs = 24 * 60 * 60 * 1000;
    const specs = [
      { section: '143(1)(a) Proposed Adjustment', status: 'Open', offsetDays: 4, priority: 'High' },
      { section: '139(9) Defective', status: 'In progress', offsetDays: 6, priority: 'High' },
      { section: '245 Refund Adjustment', status: 'Open', offsetDays: -2, priority: 'High' },
      { section: '142(1)', status: 'Open', offsetDays: 14, priority: 'Medium' },
      { section: '143(2) Scrutiny', status: 'Response filed', offsetDays: 20, priority: 'Medium' },
      { section: '154 Rectification Order', status: 'Closed', offsetDays: -10, priority: 'Low' },
      { section: 'Demand', status: 'Open', offsetDays: 5, priority: 'High' },
    ];
    return specs.map((sp, idx) => ({
      id: `ntc_${tenantId}_${idx + 1}`,
      tenantId,
      clientId: clientsList[idx].id,
      returnId: null,
      ay: 'AY 2025-26',
      section: sp.section,
      din: `ITBA/DIN/${tenantId.slice(-3).toUpperCase()}${10040 + idx}`,
      issueDate: new Date(Date.now() - 10 * dayMs).toISOString().slice(0, 10),
      dueDate: new Date(Date.now() + sp.offsetDays * dayMs).toISOString().slice(0, 10),
      source: idx % 2 === 0 ? 'Portal fetch' : 'Manual upload',
      status: sp.status,
      assignedTo: usersList[idx % usersList.length].id,
      priority: sp.priority,
      summary: `${sp.section} notice regarding mismatch or verification for ${clientsList[idx].name}.`,
      responses: [],
      attachments: [],
      outcome: sp.status === 'Closed' ? 'Rectification accepted, nil demand.' : '',
      history: [{ status: sp.status, by: usersList[0].name, at: now, note: `Seeded (${sp.status})` }],
      createdAt: now,
      updatedAt: now,
    }));
  };

  const buildSeedTasks = (tenantId, clientsList, usersList) => {
    const dayMs = 24 * 60 * 60 * 1000;
    const titles = [
      'Collect Form 16 Part A & B',
      'Reconcile AIS dividend entries',
      'Verify capital gains broker statement',
      'Follow up on bank IFSC validation',
      'Obtain client OTP for ERI consent',
      'Review 80D health insurance receipts',
      'Prepare 139(9) defect response',
      'Draft computation for review',
      'Schedule e-verification call',
      'Upload signed ITR-V acknowledgement',
    ];
    const statuses = ['To do', 'In progress', 'Waiting on client', 'Done'];
    return titles.map((title, idx) => ({
      id: `tsk_${tenantId}_${idx + 1}`,
      tenantId,
      title,
      description: `Follow-up item for ${clientsList[idx].name}`,
      clientId: clientsList[idx].id,
      returnId: null,
      noticeId: null,
      assignedTo: usersList[idx % usersList.length].id,
      dueDate: new Date(Date.now() + (idx - 2) * 2 * dayMs).toISOString().slice(0, 10),
      priority: idx % 3 === 0 ? 'High' : idx % 2 === 0 ? 'Medium' : 'Low',
      status: statuses[idx % statuses.length],
      comments: [],
      createdBy: usersList[0].id,
      createdByName: usersList[0].name,
      createdAt: now,
      updatedAt: now,
    }));
  };

  const sharmaNotices = buildSeedNotices('tenant_sharma', sharmaClients, users.filter((u) => u.tenantId === 'tenant_sharma'));
  const mehtaNotices = buildSeedNotices('tenant_mehta', mehtaClients, users.filter((u) => u.tenantId === 'tenant_mehta'));
  const sharmaTasks = buildSeedTasks('tenant_sharma', sharmaClients, users.filter((u) => u.tenantId === 'tenant_sharma'));
  const mehtaTasks = buildSeedTasks('tenant_mehta', mehtaClients, users.filter((u) => u.tenantId === 'tenant_mehta'));

  const sampleForm16Specs = [
    {
      id: 'doc_seed_f16_1',
      blobKey: 'blob_doc_seed_f16_1',
      tenantId: 'tenant_sharma',
      client: sharmaClients[0],
      employerName: 'Apex Technologies Pvt Ltd',
      employerTan: 'MUMA12345B',
      grossSalary: 1450000,
      totalTds: 118500,
    },
    {
      id: 'doc_seed_f16_2',
      blobKey: 'blob_doc_seed_f16_2',
      tenantId: 'tenant_sharma',
      client: sharmaClients[1],
      employerName: 'Horizon Financial Services',
      employerTan: 'MUMH98765C',
      grossSalary: 1120000,
      totalTds: 74000,
    },
  ];

  const seededDocs = sampleForm16Specs.map((spec) => ({
    id: spec.id,
    blobKey: spec.blobKey,
    tenantId: spec.tenantId,
    clientId: spec.client.id,
    ay: 'AY 2025-26',
    category: 'Form 16',
    name: `Form16_${spec.client.pan}_AY25-26.pdf`,
    type: 'application/pdf',
    size: 2048,
    uploadedBy: 'usr_sharma_owner',
    uploadedByName: 'Rajesh Sharma',
    date: now,
    source: 'Generated',
  }));

  const coupons = [
    {
      code: 'FINX20',
      type: 'percent',
      value: 20,
      validFrom: '2025-01-01',
      validTo: '2028-12-31',
      maxUses: 100,
      usedCount: 0,
      usedByTenants: [],
      allowedPlans: ['Solo', 'Professional', 'Enterprise'],
    },
    {
      code: 'CA500',
      type: 'flat',
      value: 500,
      validFrom: '2025-01-01',
      validTo: '2028-12-31',
      maxUses: 50,
      usedCount: 0,
      usedByTenants: [],
      allowedPlans: ['Professional'],
    },
    {
      code: 'EXPIRED10',
      type: 'percent',
      value: 10,
      validFrom: '2024-01-01',
      validTo: '2024-12-31',
      maxUses: 100,
      usedCount: 0,
      usedByTenants: [],
      allowedPlans: ['Solo', 'Professional', 'Enterprise'],
    },
  ];

  const adminRoles = buildDefaultAdminRoles();
  const sampleApprovals = [
    {
      id: 'apr_seed_1',
      requesterId: 'usr_enreta_ops',
      requesterName: 'Asha Menon (Ops Mgr)',
      action: 'Change Tenant Plan',
      targetSummary: 'Mehta Tax Consultants -> Enterprise override',
      reason: 'Annual enterprise onboarding agreement signed.',
      status: 'Pending',
      reviewerId: null,
      reviewerName: null,
      reviewedAt: null,
      createdAt: now,
    },
    {
      id: 'apr_seed_lead_disc',
      requesterId: 'usr_enreta_sales_exec',
      requesterName: 'Kavita Rao (Sales Exec)',
      action: 'Approve Lead Discount',
      targetSummary: 'Patel & Partners (Enterprise: 25% off → ₹29,999)',
      reason: 'Multi-branch CA firm committing to 3-year rollout.',
      payload: { leadId: 'LD-1013', plan: 'Enterprise', discountPct: 25, offerPrice: 29999 },
      status: 'Pending',
      reviewerId: null,
      reviewerName: null,
      reviewedAt: null,
      createdAt: now,
    },
  ];

  const seedTickets = [
    { id: 'TKT-1001', tenantId: 'tenant_sharma', firmName: 'Sharma & Associates', subject: 'Aadhaar OTP not received for ITR-2 e-verification', category: 'E-verification', priority: 'Urgent', status: 'Escalated', source: 'In-app', team: 'L1', assignedTo: 'usr_enreta_support_agent', assignedToName: 'Divya Pillai (Support)', hoursAgo: 6, frDone: false, resDone: false },
    { id: 'TKT-1002', tenantId: 'tenant_sharma', firmName: 'Sharma & Associates', subject: 'ERI_SESSION_EXPIRED during bulk filing queue', category: 'Filing / ERI', priority: 'High', status: 'In Progress', source: 'In-app', team: 'L1', assignedTo: 'usr_enreta_support_agent', assignedToName: 'Divya Pillai (Support)', hoursAgo: 20, frDone: true, resDone: false },
    { id: 'TKT-1003', tenantId: 'tenant_sharma', firmName: 'Sharma & Associates', subject: 'GST invoice missing firm GSTIN', category: 'Billing & subscription', priority: 'Medium', status: 'Waiting for Customer', source: 'Email', team: 'Billing', assignedTo: 'usr_enreta_finance', assignedToName: 'Meena Shah (Finance)', hoursAgo: 12, frDone: true, resDone: false },
    { id: 'TKT-1004', tenantId: 'tenant_sharma', firmName: 'Sharma & Associates', subject: '87A marginal relief calculation query for AY 2026-27', category: 'Tax computation', priority: 'Medium', status: 'Resolved', source: 'In-app', team: 'L1', assignedTo: 'usr_enreta_support_agent2', assignedToName: 'Arjun Nair (Support)', hoursAgo: 48, frDone: true, resDone: true, csat: { rating: 5, comment: 'Quick and accurate explanation!', submittedBy: 'Rajesh Sharma', submittedAt: now } },
    { id: 'TKT-1005', tenantId: 'tenant_sharma', firmName: 'Sharma & Associates', subject: 'Staff role unable to export client list', category: 'Account & login', priority: 'Low', status: 'Closed', source: 'Staff', team: 'L1', assignedTo: 'usr_enreta_support_agent', assignedToName: 'Divya Pillai (Support)', hoursAgo: 240, frDone: true, resDone: true, csat: { rating: 4, comment: 'Resolved smoothly.', submittedBy: 'Priya Nair', submittedAt: now } },
    { id: 'TKT-1006', tenantId: 'tenant_sharma', firmName: 'Sharma & Associates', subject: 'Refund status showing bank account mismatch', category: 'Refund & status', priority: 'High', status: 'Assigned', source: 'WhatsApp', team: 'L1', assignedTo: 'usr_enreta_support_agent2', assignedToName: 'Arjun Nair (Support)', hoursAgo: 3.5, frDone: false, resDone: false },
    { id: 'TKT-1007', tenantId: 'tenant_sharma', firmName: 'Sharma & Associates', subject: 'Form 16 PDF parser missing 80CCD(1B)', category: 'Bug', priority: 'Medium', status: 'New', source: 'In-app', team: 'L1', assignedTo: null, assignedToName: null, hoursAgo: 1, frDone: false, resDone: false },
    { id: 'TKT-1008', tenantId: 'tenant_sharma', firmName: 'Sharma & Associates', subject: 'Add Tally XML import support', category: 'Feature request', priority: 'Low', status: 'Resolved', source: 'Email', team: 'L1', assignedTo: 'usr_enreta_support_agent2', assignedToName: 'Arjun Nair (Support)', hoursAgo: 96, frDone: true, resDone: true },
    { id: 'TKT-1009', tenantId: 'tenant_sharma', firmName: 'Sharma & Associates', subject: 'Coupon CA500 not applying on Enterprise upgrade', category: 'Billing & subscription', priority: 'High', status: 'In Progress', source: 'In-app', team: 'Billing', assignedTo: 'usr_enreta_finance', assignedToName: 'Meena Shah (Finance)', hoursAgo: 2, frDone: true, resDone: false },
    { id: 'TKT-1010', tenantId: 'tenant_sharma', firmName: 'Sharma & Associates', subject: 'Need 2FA reset for Reviewer account', category: 'Account & login', priority: 'Urgent', status: 'Resolved', source: 'WhatsApp', team: 'L1', assignedTo: 'usr_enreta_support_agent', assignedToName: 'Divya Pillai (Support)', hoursAgo: 10, frDone: true, resDone: true, csat: { rating: 5, comment: 'Super fast support!', submittedBy: 'Rajesh Sharma', submittedAt: now } },
    { id: 'TKT-1011', tenantId: 'tenant_sharma', firmName: 'Sharma & Associates', subject: 'AIS SFT mutual fund mismatch alert', category: 'Tax computation', priority: 'Medium', status: 'Assigned', source: 'In-app', team: 'L1', assignedTo: 'usr_enreta_support_agent', assignedToName: 'Divya Pillai (Support)', hoursAgo: 5, frDone: false, resDone: false },
    { id: 'TKT-1012', tenantId: 'tenant_mehta', firmName: 'Mehta Tax Consultants', subject: 'ITR-3 schema validation error on schedule BP', category: 'Filing / ERI', priority: 'Urgent', status: 'In Progress', source: 'In-app', team: 'L1', assignedTo: 'usr_enreta_support_agent2', assignedToName: 'Arjun Nair (Support)', hoursAgo: 0.85, frDone: false, resDone: false },
    { id: 'TKT-1013', tenantId: 'tenant_mehta', firmName: 'Mehta Tax Consultants', subject: 'UPI AutoPay mandate renewal failed', category: 'Billing & subscription', priority: 'High', status: 'Escalated', source: 'Email', team: 'Billing', assignedTo: 'usr_enreta_finance', assignedToName: 'Meena Shah (Finance)', hoursAgo: 26, frDone: false, resDone: false },
    { id: 'TKT-1014', tenantId: 'tenant_mehta', firmName: 'Mehta Tax Consultants', subject: '143(1) intimation PDF download blank', category: 'Bug', priority: 'High', status: 'Waiting for Customer', source: 'In-app', team: 'L1', assignedTo: 'usr_enreta_support_agent', assignedToName: 'Divya Pillai (Support)', hoursAgo: 15, frDone: true, resDone: false },
    { id: 'TKT-1015', tenantId: 'tenant_mehta', firmName: 'Mehta Tax Consultants', subject: 'EVC via bank account failing for HUF', category: 'E-verification', priority: 'Medium', status: 'Assigned', source: 'WhatsApp', team: 'L1', assignedTo: 'usr_enreta_support_agent2', assignedToName: 'Arjun Nair (Support)', hoursAgo: 7, frDone: false, resDone: false },
    { id: 'TKT-1016', tenantId: 'tenant_mehta', firmName: 'Mehta Tax Consultants', subject: 'Bulk client CSV upload duplicate PAN warning', category: 'Other', priority: 'Low', status: 'Resolved', source: 'In-app', team: 'L1', assignedTo: 'usr_enreta_support_agent', assignedToName: 'Divya Pillai (Support)', hoursAgo: 72, frDone: true, resDone: true, csat: { rating: 4, comment: 'Clear guidance.', submittedBy: 'Vikram Mehta', submittedAt: now } },
    { id: 'TKT-1017', tenantId: 'tenant_mehta', firmName: 'Mehta Tax Consultants', subject: 'Request custom client limit override for 700 clients', category: 'Billing & subscription', priority: 'Medium', status: 'Closed', source: 'Staff', team: 'Billing', assignedTo: 'usr_enreta_finance', assignedToName: 'Meena Shah (Finance)', hoursAgo: 300, frDone: true, resDone: true },
    { id: 'TKT-1018', tenantId: 'tenant_mehta', firmName: 'Mehta Tax Consultants', subject: '234C interest calculation clarification', category: 'Tax computation', priority: 'Low', status: 'New', source: 'Email', team: 'L1', assignedTo: null, assignedToName: null, hoursAgo: 2, frDone: false, resDone: false },
    { id: 'TKT-1019', tenantId: 'tenant_mehta', firmName: 'Mehta Tax Consultants', subject: 'DSC token not detected in browser', category: 'E-verification', priority: 'High', status: 'In Progress', source: 'In-app', team: 'L1', assignedTo: 'usr_enreta_support_agent', assignedToName: 'Divya Pillai (Support)', hoursAgo: 3.4, frDone: false, resDone: false },
    { id: 'TKT-1020', tenantId: 'tenant_mehta', firmName: 'Mehta Tax Consultants', subject: 'CPC refund re-issue request steps', category: 'Refund & status', priority: 'Medium', status: 'Resolved', source: 'WhatsApp', team: 'L1', assignedTo: 'usr_enreta_support_agent2', assignedToName: 'Arjun Nair (Support)', hoursAgo: 36, frDone: true, resDone: true },
    { id: 'TKT-1021', tenantId: 'tenant_mehta', firmName: 'Mehta Tax Consultants', subject: 'Carry-forward loss display in ITR-2 summary', category: 'Tax computation', priority: 'Low', status: 'Assigned', source: 'In-app', team: 'L1', assignedTo: 'usr_enreta_support_agent2', assignedToName: 'Arjun Nair (Support)', hoursAgo: 4, frDone: true, resDone: false },
    { id: 'TKT-1022', tenantId: 'tenant_sharma', firmName: 'Sharma & Associates', subject: 'Client consent OTP expired immediately', category: 'Account & login', priority: 'Medium', status: 'New', source: 'WhatsApp', team: 'L1', assignedTo: null, assignedToName: null, hoursAgo: 0.5, frDone: false, resDone: false },
  ].map((t) => {
    const createdAt = new Date(Date.now() - t.hoursAgo * 3600 * 1000).toISOString();
    const firstResponseAt = t.frDone ? new Date(Date.now() - Math.max(0, t.hoursAgo - 0.5) * 3600 * 1000).toISOString() : null;
    const resolvedAt = t.resDone ? new Date(Date.now() - Math.max(0, t.hoursAgo - 2) * 3600 * 1000).toISOString() : null;
    const closedAt = t.status === 'Closed' ? resolvedAt : null;
    return {
      id: t.id,
      tenantId: t.tenantId,
      firmName: t.firmName,
      createdByUserId: t.tenantId === 'tenant_sharma' ? 'usr_sharma_owner' : 'usr_mehta_owner',
      createdByName: t.tenantId === 'tenant_sharma' ? 'Rajesh Sharma' : 'Vikram Mehta',
      subject: t.subject,
      description: `${t.subject}. Please assist our firm team.`,
      category: t.category,
      priority: t.priority,
      status: t.status,
      source: t.source,
      team: t.team,
      assignedTo: t.assignedTo,
      assignedToName: t.assignedToName,
      linkedClientId: null,
      linkedReturnId: null,
      pausedMs: 0,
      waitingSince: t.status === 'Waiting for Customer' ? new Date(Date.now() - 2 * 3600 * 1000).toISOString() : null,
      firstResponseAt,
      resolvedAt,
      closedAt,
      mergedIntoId: null,
      csat: t.csat || null,
      messages: [
        {
          id: `tmsg_${t.id}_1`,
          authorId: t.tenantId === 'tenant_sharma' ? 'usr_sharma_owner' : 'usr_mehta_owner',
          authorName: t.tenantId === 'tenant_sharma' ? 'Rajesh Sharma' : 'Vikram Mehta',
          authorType: 'filer',
          internal: false,
          body: `${t.subject}. Please assist our firm team.`,
          attachments: [],
          createdAt,
        },
        ...(t.assignedTo
          ? [
              {
                id: `tmsg_${t.id}_internal`,
                authorId: t.assignedTo,
                authorName: t.assignedToName,
                authorType: 'agent',
                internal: true,
                body: 'Internal check: verified tenant plan & ERI logs.',
                attachments: [],
                createdAt,
              },
            ]
          : []),
      ],
      createdAt,
      updatedAt: now,
    };
  });

  db.set('support_tickets', seedTickets);
  db.set('clock_offset_ms', 0);
  db.set('admin_roles', adminRoles);
  db.set('admin_approvals', sampleApprovals);
  db.set('admin_approval_settings', { requireApproval: true });
  db.set('plans', DEFAULT_PLANS);
  db.set('coupons', coupons);
  const sampleOrders = [
    {
      id: 'ord_seed_1',
      tenantId: 'tenant_mehta',
      targetPlanName: 'Professional',
      actionType: 'renewal',
      pricing: { taxableValue: 14999, cgst: 0, sgst: 0, igst: 2700, total: 17699, couponDiscount: 0 },
      buyerDetails: { firmName: 'Mehta Tax Consultants', state: 'Gujarat', gstin: '' },
      status: 'Paid',
      paymentMethod: 'Card',
      last4: '4242',
      paidAt: '2026-02-20T11:30:00.000Z',
      createdAt: '2026-02-20T11:30:00.000Z',
    },
    {
      id: 'ord_seed_2',
      tenantId: 'tenant_mehta',
      targetPlanName: 'Enterprise',
      actionType: 'upgrade',
      pricing: { taxableValue: 25000, cgst: 0, sgst: 0, igst: 4500, total: 29500, couponDiscount: 0 },
      buyerDetails: { firmName: 'Mehta Tax Consultants', state: 'Gujarat', gstin: '' },
      status: 'Failed',
      paymentMethod: 'UPI',
      last4: '',
      createdAt: now,
    },
  ];
  const sampleInvoices = [
    {
      id: 'inv_seed_1',
      tenantId: 'tenant_mehta',
      orderId: 'ord_seed_1',
      invoiceNumber: 'FINX/2025-26/0001',
      financialYear: '2025-26',
      date: '2026-02-20T11:30:00.000Z',
      seller: { legalName: 'Enreta Services Private Limited', gstin: '27AABCE0000A1Z5', state: 'Maharashtra', sacCode: '998314' },
      buyer: sampleOrders[0].buyerDetails,
      planName: 'Professional',
      actionType: 'renewal',
      pricing: sampleOrders[0].pricing,
      totalInWords: 'Rupees Seventeen Thousand Six Hundred Ninety Nine Only',
      paymentMethod: 'Card',
      last4: '4242',
      paymentRef: 'PAY-MEHTA01',
    },
  ];
  db.set('billing_orders', sampleOrders);
  db.set('billing_invoices', sampleInvoices);
  db.set('processed_webhooks', []);
  db.set('tenants', tenants);
  db.set('users', users);
  db.set('clients', [...sharmaClients, ...mehtaClients]);
  db.set('returns', [...sharmaReturns, ...mehtaReturns]);
  db.set('notices', [...sharmaNotices, ...mehtaNotices]);
  db.set('tasks', [...sharmaTasks, ...mehtaTasks]);
  db.set('documents', seededDocs);
  db.set('audit_logs', [
    { id: 'aud_seed_1', action: 'return_filed', details: 'Filed ITR-2 for AY 2025-26 (Ack: 5829101125009)', entity: 'Return', beforeAfter: 'Approved → Filed', actorType: 'filer', tenantId: 'tenant_sharma', userId: 'usr_sharma_owner', userName: 'Rajesh Sharma', userEmail: 'rajesh@sharmaca.in', userRole: 'Owner', ip: '103.24.98.42', timestamp: now },
    { id: 'aud_seed_2', action: 'return_approved', details: 'Approved ITR-1 for AY 2025-26', entity: 'Return', beforeAfter: 'In Review → Approved', actorType: 'filer', tenantId: 'tenant_sharma', userId: 'usr_sharma_reviewer', userName: 'Priya Nair', userEmail: 'priya@sharmaca.in', userRole: 'Reviewer', ip: '103.24.98.42', timestamp: now },
    { id: 'aud_seed_3', action: 'client_created', details: 'Added client Rajeshwar Agarwal (ABCPA1234F)', entity: 'Client', beforeAfter: '', actorType: 'filer', tenantId: 'tenant_sharma', userId: 'usr_sharma_staff', userName: 'Amit Verma', userEmail: 'amit@sharmaca.in', userRole: 'Staff', ip: '103.24.98.42', timestamp: now },
    { id: 'aud_seed_4', action: 'return_filed', details: 'Filed ITR-1 for Mehta Tax Consultants', entity: 'Return', beforeAfter: 'Approved → Filed', actorType: 'filer', tenantId: 'tenant_mehta', userId: 'usr_mehta_owner', userName: 'Vikram Mehta', userEmail: 'vikram@mehtatax.in', userRole: 'Owner', ip: '103.24.98.42', timestamp: now },
    { id: 'aud_seed_5', action: 'admin_plan_update', details: 'Verified Professional plan pricing (₹14,999/yr)', entity: 'Plan (Professional)', beforeAfter: 'Active', actorType: 'admin', tenantId: null, userId: 'usr_enreta_admin', userName: 'Enreta Super Admin', userEmail: 'admin@enreta.in', userRole: 'Super Admin', ip: '103.24.98.42', timestamp: now },
  ]);
  db.set('eri_logs', [
    { id: 'eri_seed_1', tenantId: 'tenant_sharma', returnId: 'ret_tenant_sharma_3', endpoint: 'submitReturn', request: { pan: 'ABCP****4F', form: 'ITR-2' }, response: { ackNumber: '582910112500901' }, status: 'SUCCESS', durationMs: 1240, attempt: 1, userId: 'usr_sharma_owner', timestamp: now },
    { id: 'eri_seed_2', tenantId: 'tenant_sharma', returnId: 'ret_tenant_sharma_4', endpoint: 'verifyAadhaarOtp', request: { pan: 'ABCP****5G', otp: '[REDACTED]' }, response: { verified: true }, status: 'SUCCESS', durationMs: 980, attempt: 1, userId: 'usr_sharma_owner', timestamp: now },
    { id: 'eri_seed_3', tenantId: 'tenant_mehta', returnId: 'ret_tenant_mehta_2', endpoint: 'getAIS', request: { pan: 'ABCP****8K', ay: 'AY 2025-26' }, response: { entries: 6 }, status: 'SUCCESS', durationMs: 1410, attempt: 1, userId: 'usr_mehta_owner', timestamp: now },
    { id: 'eri_seed_4', tenantId: 'tenant_mehta', returnId: 'ret_tenant_mehta_3', endpoint: 'getIntimation143_1', request: { pan: 'ABCP****9L', form: 'ITR-1' }, response: { outcome: 'Processed' }, status: 'SUCCESS', durationMs: 1120, attempt: 1, userId: 'usr_mehta_owner', timestamp: now },
  ]);
  db.set('notifications', [
    { id: 'ntf_seed_1', tenantId: 'tenant_sharma', userId: 'usr_sharma_owner', type: 'warning', dedupeKey: 'seed_ntf_1', title: 'Verification Pending (4 days left)', message: 'ITR-2 return is awaiting e-verification within 30-day window.', link: '/filer/returns', read: false, createdAt: now },
    { id: 'ntf_seed_2', tenantId: 'tenant_sharma', userId: 'usr_sharma_owner', type: 'danger', dedupeKey: 'seed_ntf_2', title: 'Notice u/s 139(9) Due Soon', message: 'Defective return notice response due within 7 days.', link: '/filer/notices', read: false, createdAt: now },
    { id: 'ntf_seed_3', tenantId: 'tenant_mehta', userId: 'usr_mehta_owner', type: 'info', dedupeKey: 'seed_ntf_3', title: 'Form 16 Ready for Review', message: 'Prepared return submitted for Reviewer sign-off.', link: '/filer/returns', read: false, createdAt: now },
  ]);
  db.set('messaging_logs', [
    { id: 'msg_seed_1', tenantId: 'tenant_sharma', userId: 'usr_sharma_owner', channel: 'Email', recipientMasked: 'ra***@example.in', templateId: 'return_filed', templateName: 'Return Filed', subject: 'ITR Filed for AY 2025-26 – Ack 5829101125009', body: 'Dear Rajeshwar Agarwal, your Income Tax Return has been filed.', status: 'Delivered', createdAt: now },
    { id: 'msg_seed_2', tenantId: 'tenant_sharma', userId: 'usr_sharma_owner', channel: 'WhatsApp', recipientMasked: 'XXXXXX3210', templateId: 'verification_pending', templateName: 'Verification Pending', subject: 'Action Required: E-Verify ITR', body: 'Reminder: Please share Aadhaar OTP for e-verification.', status: 'Read', createdAt: now },
  ]);
  db.set('admin_announcements', [
    { id: 'ann_seed_1', title: 'Welcome to Finxora Trial', message: 'Explore Return Wizard, Form 16 import, and GST billing during your 14-day trial.', severity: 'info', audienceType: 'plan', audiencePlans: ['Trial'], audienceTenantIds: [], startDate: '2026-01-01', endDate: '2027-12-31', dismissible: true, createdBy: 'Enreta Super Admin', createdAt: now },
  ]);
  const baseLeads = [
    { id: 'LD-1001', name: 'CA Rakesh Bansal', firmName: 'Bansal & Associates', mobile: '9810011001', email: 'rakesh@bansalca.in', city: 'New Delhi', state: 'Delhi', region: 'North', approxClients: 320, approxReturnsPerYear: 700, source: 'Demo request', planOfInterest: 'Professional', stage: 'Demo Scheduled', ownerId: 'usr_enreta_sales_exec', ownerName: 'Kavita Rao (Sales Exec)', overdue: true },
    { id: 'LD-1002', name: 'CA Nisha Parekh', firmName: 'Parekh Tax Advisors LLP', mobile: '9820011002', email: 'nisha@parekhtax.in', city: 'Mumbai', state: 'Maharashtra', region: 'West', approxClients: 650, approxReturnsPerYear: 1400, source: 'Website contact', planOfInterest: 'Enterprise', stage: 'Proposal Sent', ownerId: 'usr_enreta_sales_exec2', ownerName: 'Sandeep Kulkarni (Sales Exec)' },
    { id: 'LD-1003', name: 'CA Harish Rao', firmName: 'Rao & Co', mobile: '9845011003', email: 'harish@raoca.in', city: 'Bengaluru', state: 'Karnataka', region: 'South', approxClients: 110, approxReturnsPerYear: 250, source: 'Free trial', planOfInterest: 'Solo', stage: 'Trial', ownerId: 'usr_enreta_sales_exec', ownerName: 'Kavita Rao (Sales Exec)' },
    { id: 'LD-1004', name: 'CA Ananya Sen', firmName: 'Sen Tax Consultants', mobile: '9830011004', email: 'ananya@sentax.in', city: 'Kolkata', state: 'West Bengal', region: 'East', approxClients: 220, approxReturnsPerYear: 480, source: 'WhatsApp', planOfInterest: 'Professional', stage: 'New', ownerId: 'usr_enreta_sales_exec2', ownerName: 'Sandeep Kulkarni (Sales Exec)' },
    { id: 'LD-1005', name: 'CA Rajesh Sharma', firmName: 'Sharma & Associates', mobile: '9876543210', email: 'rajesh@sharmaca.in', city: 'Mumbai', state: 'Maharashtra', region: 'West', approxClients: 450, approxReturnsPerYear: 950, source: 'Referral', planOfInterest: 'Professional', stage: 'Won', ownerId: 'usr_enreta_sales_exec', ownerName: 'Kavita Rao (Sales Exec)', wonTenantId: 'tenant_sharma' },
    { id: 'LD-1006', name: 'CA Vikram Mehta', firmName: 'Mehta Tax Consultants', mobile: '9811122230', email: 'vikram@mehtatax.in', city: 'Ahmedabad', state: 'Gujarat', region: 'West', approxClients: 400, approxReturnsPerYear: 820, source: 'Campaign', planOfInterest: 'Professional', stage: 'Won', ownerId: 'usr_enreta_sales_exec2', ownerName: 'Sandeep Kulkarni (Sales Exec)', wonTenantId: 'tenant_mehta' },
    { id: 'LD-1007', name: 'CA Deepak Tiwari', firmName: 'Tiwari & Associates', mobile: '9826011007', email: 'deepak@tiwarica.in', city: 'Indore', state: 'Madhya Pradesh', region: 'Central', approxClients: 95, approxReturnsPerYear: 210, source: 'Email', planOfInterest: 'Solo', stage: 'Contacted', ownerId: 'usr_enreta_sales_exec', ownerName: 'Kavita Rao (Sales Exec)', overdue: true },
    { id: 'LD-1008', name: 'CA Swati Kulkarni', firmName: 'Kulkarni Tax LLP', mobile: '9822011008', email: 'swati@kulkarnitax.in', city: 'Pune', state: 'Maharashtra', region: 'West', approxClients: 280, approxReturnsPerYear: 600, source: 'Import', planOfInterest: 'Professional', stage: 'Lost', ownerId: 'usr_enreta_sales_exec2', ownerName: 'Sandeep Kulkarni (Sales Exec)', lostReason: 'Using legacy desktop software this year' },
    { id: 'LD-1009', name: 'CA Vivek Iyer', firmName: 'Iyer & Co', mobile: '9840011009', email: 'vivek@iyerca.in', city: 'Chennai', state: 'Tamil Nadu', region: 'South', approxClients: 520, approxReturnsPerYear: 1100, source: 'Demo request', planOfInterest: 'Enterprise', stage: 'New', ownerId: null, ownerName: 'Sales Manager Queue' },
    { id: 'LD-1010', name: 'CA Pooja Malhotra', firmName: 'Malhotra FinTax', mobile: '9814011010', email: 'pooja@malhotrafintax.in', city: 'Chandigarh', state: 'Punjab', region: 'North', approxClients: 190, approxReturnsPerYear: 420, source: 'Manual', planOfInterest: 'Professional', stage: 'Demo Scheduled', ownerId: 'usr_enreta_sales_exec', ownerName: 'Kavita Rao (Sales Exec)' },
    { id: 'LD-1011', name: 'CA Arjun Reddy', firmName: 'Reddy Tax Advisory', mobile: '9849011011', email: 'arjun@reddytax.in', city: 'Hyderabad', state: 'Telangana', region: 'South', approxClients: 340, approxReturnsPerYear: 760, source: 'Campaign', planOfInterest: 'Professional', stage: 'Proposal Sent', ownerId: 'usr_enreta_sales_exec2', ownerName: 'Sandeep Kulkarni (Sales Exec)' },
    { id: 'LD-1012', name: 'CA Manish Gupta', firmName: 'Gupta & Associates', mobile: '9829011012', email: 'manish@guptaca.in', city: 'Jaipur', state: 'Rajasthan', region: 'North', approxClients: 140, approxReturnsPerYear: 300, source: 'Website contact', planOfInterest: 'Solo', stage: 'Contacted', ownerId: 'usr_enreta_sales_exec', ownerName: 'Kavita Rao (Sales Exec)' },
    { id: 'LD-1013', name: 'CA Ketan Patel', firmName: 'Patel & Partners', mobile: '9825011013', email: 'ketan@patelpartners.in', city: 'Surat', state: 'Gujarat', region: 'West', approxClients: 780, approxReturnsPerYear: 1650, source: 'Demo request', planOfInterest: 'Enterprise', stage: 'Negotiation', ownerId: 'usr_enreta_sales_exec', ownerName: 'Kavita Rao (Sales Exec)', offer: { plan: 'Enterprise', basePrice: 39999, discountPct: 25, offerPrice: 29999, status: 'Pending approval', approvalRequestId: 'apr_seed_lead_disc', createdBy: 'Kavita Rao (Sales Exec)', createdAt: now } },
    { id: 'LD-1014', name: 'CA Neha Joshi', firmName: 'Joshi & Associates', mobile: '9823011014', email: 'neha@joshica.in', city: 'Nagpur', state: 'Maharashtra', region: 'West', approxClients: 160, approxReturnsPerYear: 350, source: 'WhatsApp', planOfInterest: 'Professional', stage: 'Lost', ownerId: 'usr_enreta_sales_exec', ownerName: 'Kavita Rao (Sales Exec)', lostReason: 'Budget constraints for FY 2026-27' },
    { id: 'LD-1015', name: 'CA Gaurav Sinha', firmName: 'Sinha Tax Consultants', mobile: '9835011015', email: 'gaurav@sinhatax.in', city: 'Patna', state: 'Bihar', region: 'East', approxClients: 130, approxReturnsPerYear: 290, source: 'Email', planOfInterest: 'Solo', stage: 'Lost', ownerId: 'usr_enreta_sales_exec2', ownerName: 'Sandeep Kulkarni (Sales Exec)', lostReason: 'Partner retirement, no new tools' },
    { id: 'LD-1016', name: 'CA Meera Krishnan', firmName: 'Krishnan & Co', mobile: '9847011016', email: 'meera@krishnanca.in', city: 'Kochi', state: 'Kerala', region: 'South', approxClients: 260, approxReturnsPerYear: 550, source: 'Referral', planOfInterest: 'Professional', stage: 'Lost', ownerId: 'usr_enreta_sales_exec', ownerName: 'Kavita Rao (Sales Exec)', lostReason: 'Chose in-house Excel macros' },
  ];

  const sourcesCycle = ['Website contact', 'Demo request', 'Free trial', 'WhatsApp', 'Email', 'Campaign', 'Manual', 'Import', 'Referral'];
  const stagesCycle = ['New', 'Contacted', 'Demo Scheduled', 'Proposal Sent', 'Negotiation', 'Trial'];
  const regionsCycle = [
    { city: 'Lucknow', state: 'Uttar Pradesh', region: 'North' },
    { city: 'Pune', state: 'Maharashtra', region: 'West' },
    { city: 'Bengaluru', state: 'Karnataka', region: 'South' },
    { city: 'Bhubaneswar', state: 'Odisha', region: 'East' },
    { city: 'Bhopal', state: 'Madhya Pradesh', region: 'Central' },
  ];
  const plansCycle = ['Solo', 'Professional', 'Enterprise'];

  for (let i = 17; i <= 42; i += 1) {
    const loc = regionsCycle[i % regionsCycle.length];
    const exec = i % 2 === 0
      ? { id: 'usr_enreta_sales_exec', name: 'Kavita Rao (Sales Exec)' }
      : { id: 'usr_enreta_sales_exec2', name: 'Sandeep Kulkarni (Sales Exec)' };
    baseLeads.push({
      id: `LD-${1000 + i}`,
      name: `CA Partner ${i}`,
      firmName: `Apex Tax Firm ${i} & Associates`,
      mobile: `98000${String(10000 + i).slice(-5)}`,
      email: `partner${i}@apextax${i}.in`,
      city: loc.city,
      state: loc.state,
      region: loc.region,
      approxClients: 80 + i * 10,
      approxReturnsPerYear: 180 + i * 22,
      source: sourcesCycle[i % sourcesCycle.length],
      planOfInterest: plansCycle[i % plansCycle.length],
      stage: stagesCycle[i % stagesCycle.length],
      ownerId: exec.id,
      ownerName: exec.name,
      overdue: i % 5 === 0,
    });
  }

  const seedLeads = baseLeads.map((l, idx) => ({
    ...l,
    campaign: l.source === 'Campaign' ? 'ITR-Season-2026' : '',
    utm: { utm_source: l.source.toLowerCase(), utm_campaign: 'fy26', utm_medium: 'web' },
    notes: '',
    nextFollowUpAt: l.overdue
      ? new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString().slice(0, 10)
      : new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString().slice(0, 10),
    lostReason: l.lostReason || '',
    wonTenantId: l.wonTenantId || null,
    offer: l.offer || null,
    timeline: [
      { id: `ltl_${l.id}_3`, type: 'call', text: 'Call logged (Connected, 8 mins): Discussed ITR-1 to 7 workflow.', by: l.ownerName, at: now },
      ...(idx % 2 === 0 ? [{ id: `ltl_${l.id}_2`, type: 'demo', text: 'Demo scheduled and invite sent.', by: l.ownerName, at: now }] : []),
      { id: `ltl_${l.id}_1`, type: 'created', text: `Lead seeded (${l.source}).`, by: 'System', at: now },
    ],
    createdAt: now,
    updatedAt: now,
  }));

  const thisMonth = now.slice(0, 7);
  const [ty, tm] = thisMonth.split('-').map(Number);
  const prevMonth = new Date(Date.UTC(ty, tm - 2, 1)).toISOString().slice(0, 7);
  db.set('crm_targets', {
    [prevMonth]: {
      usr_enreta_sales_exec: { leadsContacted: 18, demosDone: 7, dealsWon: 3, revenueWon: 40000, dailyFollowUpTarget: 5 },
      usr_enreta_sales_exec2: { leadsContacted: 18, demosDone: 7, dealsWon: 3, revenueWon: 40000, dailyFollowUpTarget: 5 },
    },
    [thisMonth]: {
      usr_enreta_sales_exec: { leadsContacted: 20, demosDone: 8, dealsWon: 3, revenueWon: 45000, dailyFollowUpTarget: 5 },
      usr_enreta_sales_exec2: { leadsContacted: 20, demosDone: 8, dealsWon: 3, revenueWon: 45000, dailyFollowUpTarget: 5 },
    },
  });

  db.set('crm_leads', seedLeads);
  db.set('seeded', true);
  db.set('seed_version', 2);
  db.set('trial_default_ends', trialEndsAt);

  return seedSampleForm16Blobs(sampleForm16Specs);
}

export function ensureSeeded() {
  if (!db.get('seeded', false) || db.get('seed_version', 0) !== 2) {
    seedDatabase();
  }
}

export async function resetDemoData() {
  db.clearAll();
  await blobStore.clearAllBlobs();
  await seedDatabase();
}
