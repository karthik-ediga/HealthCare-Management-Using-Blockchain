const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("HealthCarePlatform access requests", function () {
  async function deployWithApprovedDoctor() {
    const [owner, doctor, patient, other] = await ethers.getSigners();
    const factory = await ethers.getContractFactory("HealthCarePlatform");
    const platform = await factory.deploy();
    await platform.waitForDeployment();
    await platform.connect(owner).setDoctorApproval(doctor.address, true);
    return { platform, doctor, patient, other };
  }

  it("creates a request and lets the patient grant record access", async function () {
    const { platform, doctor, patient } = await deployWithApprovedDoctor();

    await expect(
      platform.connect(doctor).requestRecordAccessWithPolicy(
        patient.address,
        "Clinical review",
        3600
      )
    ).to.emit(platform, "AccessRequested")
      .withArgs(1, patient.address, doctor.address, "Clinical review");

    expect((await platform.getAccessRequest(1)).status).to.equal(0n);
    await platform.connect(patient).respondToAccessRequest(1, true);

    expect((await platform.getAccessRequest(1)).status).to.equal(1n);
    expect(await platform.hasRecordAccess(patient.address, doctor.address)).to.equal(true);
  });

  it("rejects access requests from unapproved doctors", async function () {
    const { platform, patient, other } = await deployWithApprovedDoctor();

    await expect(
      platform.connect(other).requestRecordAccessWithPolicy(
        patient.address,
        "Clinical review",
        3600
      )
    ).to.be.revertedWith("Doctor not approved");
  });
});
