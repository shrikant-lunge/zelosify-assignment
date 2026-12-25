import prisma from "../config/prisma/prisma.js";

const TENANT_NAME = "Bruce Wayne Corp";

/**
 * Seeds "Bruce Wayne Corp", a sample Hiring Manager & IT Vendor user (if missing),
 * and 12 diverse contract openings under the same tenant.
 */
async function seedOpenings() {
  try {
    console.log("🌱 Seeding openings data...");

    // 1. Find or create tenant "Bruce Wayne Corp"
    let tenant = await prisma.tenants.findFirst({
      where: { companyName: TENANT_NAME },
    });

    if (!tenant) {
      tenant = await prisma.tenants.create({
        data: { companyName: TENANT_NAME },
      });
      console.log(`✅ Created tenant: ${tenant.companyName} (${tenant.tenantId})`);
    } else {
      console.log(`ℹ️ Using existing tenant: ${tenant.companyName} (${tenant.tenantId})`);
    }

    // 2. Find or create a Hiring Manager under this tenant
    let hiringManager = await prisma.user.findFirst({
      where: {
        tenantId: tenant.tenantId,
        role: "HIRING_MANAGER",
      },
    });

    if (!hiringManager) {
      hiringManager = await prisma.user.create({
        data: {
          username: "lucius.fox",
          email: "lucius.fox@waynecorp.com",
          firstName: "Lucius",
          lastName: "Fox",
          department: "Engineering",
          role: "HIRING_MANAGER",
          tenantId: tenant.tenantId,
          profileComplete: true,
        },
      });
      console.log(`✅ Created Hiring Manager: ${hiringManager.firstName} ${hiringManager.lastName}`);
    }

    // 3. Find or create an IT Vendor under this tenant
    const existingVendor = await prisma.user.findFirst({
      where: {
        tenantId: tenant.tenantId,
        role: "IT_VENDOR",
      },
    });

    if (!existingVendor) {
      await prisma.user.create({
        data: {
          username: "gotham.staffing",
          email: "vendor@gothamstaffing.com",
          firstName: "Alfred",
          lastName: "Pennyworth",
          department: "Vendor Partners",
          role: "IT_VENDOR",
          tenantId: tenant.tenantId,
          profileComplete: true,
        },
      });
      console.log("✅ Created IT Vendor user under Bruce Wayne Corp");
    }

    // 4. Seed 12 diverse openings if fewer than 12 exist for this tenant
    const existingCount = await prisma.opening.count({
      where: { tenantId: tenant.tenantId },
    });

    if (existingCount >= 12) {
      console.log(`ℹ️ Tenant already has ${existingCount} openings. Skipping creation.`);
      return;
    }

    const openingsData = [
      {
        title: "Senior Full-Stack Engineer (React / Node.js)",
        description:
          "Build multi-tenant enterprise portals. Required skills: React, TypeScript, Node.js, PostgreSQL, REST API.",
        location: "Remote",
        contractType: "Full-Time Contract",
        experienceMin: 5,
        experienceMax: 8,
      },
      {
        title: "Backend TypeScript & Prisma Developer",
        description:
          "Design scalable APIs and database schemas. Required skills: TypeScript, Node.js, Express, Prisma, PostgreSQL, Docker.",
        location: "Gotham City, NY",
        contractType: "C2C",
        experienceMin: 3,
        experienceMax: 6,
      },
      {
        title: "AI / LLM Integration Engineer",
        description:
          "Build tool-using AI agents with structured outputs. Required skills: Python, TypeScript, LLM, Prompt Engineering, REST API, JSON Schema.",
        location: "Remote",
        contractType: "W2 Contract",
        experienceMin: 4,
        experienceMax: 7,
      },
      {
        title: "Cloud DevOps Engineer (AWS)",
        description:
          "Manage S3, ECS, and CI/CD pipelines. Required skills: AWS, Docker, Kubernetes, Terraform, Linux, CI/CD.",
        location: "New York, NY",
        contractType: "Full-Time Contract",
        experienceMin: 5,
        experienceMax: 10,
      },
      {
        title: "Frontend Next.js Specialist",
        description:
          "Deliver accessible, responsive dashboards. Required skills: Next.js, React, Redux, Tailwind CSS, JavaScript, HTML, CSS.",
        location: "Remote",
        contractType: "Part-Time Contract",
        experienceMin: 2,
        experienceMax: 5,
      },
      {
        title: "Principal Security Architect",
        description:
          "Lead RBAC, OAuth2, and Keycloak identity architecture. Required skills: Keycloak, OAuth2, JWT, RBAC, Security, Node.js.",
        location: "Gotham City, NY",
        contractType: "C2C",
        experienceMin: 8,
        experienceMax: 12,
      },
      {
        title: "Data Platform Engineer",
        description:
          "Build ETL pipelines and analytics stores. Required skills: Python, SQL, PostgreSQL, Apache Spark, AWS, Docker.",
        location: "Austin, TX",
        contractType: "W2 Contract",
        experienceMin: 4,
        experienceMax: 7,
      },
      {
        title: "QA Automation Lead",
        description:
          "Own unit, integration, and load testing suites. Required skills: Vitest, Playwright, TypeScript, CI/CD, API Testing.",
        location: "Remote",
        contractType: "Full-Time Contract",
        experienceMin: 3,
        experienceMax: 6,
      },
      {
        title: "Site Reliability Engineer (SRE)",
        description:
          "Improve observability, logging, and P95 latency SLAs. Required skills: Kubernetes, Prometheus, Grafana, AWS, Linux, Go.",
        location: "Chicago, IL",
        contractType: "C2C",
        experienceMin: 4,
        experienceMax: 9,
      },
      {
        title: "Java / Spring Boot Microservices Consultant",
        description:
          "Modernize legacy billing services. Required skills: Java, Spring Boot, PostgreSQL, Kafka, Docker, Microservices.",
        location: "New York, NY",
        contractType: "W2 Contract",
        experienceMin: 5,
        experienceMax: 9,
      },
      {
        title: "Mobile React Native Developer",
        description:
          "Build cross-platform vendor companion app. Required skills: React Native, TypeScript, Redux, REST API, iOS, Android.",
        location: "Remote",
        contractType: "Part-Time Contract",
        experienceMin: 2,
        experienceMax: 4,
      },
      {
        title: "Solutions Architect (Enterprise SaaS)",
        description:
          "Guide multi-tenant SaaS rollouts and integrations. Required skills: AWS, Architecture, PostgreSQL, Node.js, Security, System Design.",
        location: "Gotham City, NY",
        contractType: "Full-Time Contract",
        experienceMin: 7,
        experienceMax: 12,
      },
    ];

    await prisma.$transaction(
      openingsData.map((item) =>
        prisma.opening.create({
          data: {
            ...item,
            tenantId: tenant!.tenantId,
            hiringManagerId: hiringManager!.id,
            status: "OPEN",
            expectedCompletionDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          },
        })
      )
    );

    console.log(`✅ Seeded ${openingsData.length} openings for ${TENANT_NAME}`);
  } catch (error) {
    console.error("❌ Error seeding openings:", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

seedOpenings();
