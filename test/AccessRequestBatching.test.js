const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("HealthCarePlatform access request batching", function () {
  async function deployWithApprovedDoctor() {
    const [owner, doctor, patient, secondPatient, other] = await ethers.getSigners();
    const factory = await ethers.getContractFactory("HealthCarePlatform");
    const platform = await factory.deploy();
    await platform.waitForDeployment();
    await platform.connect(owner).setDoctorApproval(doctor.address, true);
    return { platform, doctor, patient, secondPatient, other };
  }

  it("creates multiple requests and resolves them with mixed decisions in batches", async function () {
    const { platform, doctor, patient, secondPatient } = await deployWithApprovedDoctor();

    await platform.connect(doctor).requestRecordAccessBatchWithPolicy(
      [patient.address, secondPatient.address],
      "Medical record access request",
      3600
    );
    await platform.connect(doctor).requestRecordAccessWithPolicy(
      patient.address,
      "Medical record access request",
      3600
    );

    expect(await platform.nextRequestId()).to.equal(4n);
    await expect(
      platform.connect(patient).respondToAccessRequests([1, 2], [true, false])
    ).to.be.revertedWith("Only patient can respond");
    await platform.connect(patient).respondToAccessRequests([1, 3], [true, false]);

    expect((await platform.getAccessRequest(1)).status).to.equal(1n);
    expect((await platform.getAccessRequest(2)).status).to.equal(0n);
    expect((await platform.getAccessRequest(3)).status).to.equal(2n);
    expect(await platform.hasRecordAccess(patient.address, doctor.address)).to.equal(false);
    expect(await platform.hasRecordAccess(secondPatient.address, doctor.address)).to.equal(false);
  });

  it("rejects unauthorized and invalid batches without partially creating requests", async function () {
    const { platform, doctor, patient, other } = await deployWithApprovedDoctor();

    await expect(
      platform.connect(other).requestRecordAccessBatchWithPolicy(
        [patient.address],
        "Medical record access request",
        0
      )
    ).to.be.revertedWith("Doctor not approved");

    await expect(
      platform.connect(doctor).requestRecordAccessBatchWithPolicy(
        [patient.address, ethers.ZeroAddress],
        "Medical record access request",
        0
      )
    ).to.be.revertedWith("Invalid patient");
    await expect(
      platform.connect(doctor).requestRecordAccessBatchWithPolicy(
        [patient.address, patient.address],
        "Medical record access request",
        0
      )
    ).to.be.revertedWith("Duplicate patient");
    await expect(
      platform.connect(patient).respondToAccessRequests([], [])
    ).to.be.revertedWith("Empty batch");

    expect(await platform.nextRequestId()).to.equal(1n);
  });

  it("enforces caller ownership, matching array lengths, and the maximum batch size", async function () {
    const { platform, doctor, patient, other } = await deployWithApprovedDoctor();
    await platform.connect(doctor).requestRecordAccessWithPolicy(
      patient.address,
      "Medical record access request",
      0
    );

    await expect(
      platform.connect(other).respondToAccessRequests([1], [true])
    ).to.be.revertedWith("Only patient can respond");

    await expect(
      platform.connect(patient).respondToAccessRequests([1], [])
    ).to.be.revertedWith("Batch length mismatch");

    const tooManyRequests = Array(21).fill(1);
    const decisions = Array(21).fill(true);
    await expect(
      platform.connect(patient).respondToAccessRequests(tooManyRequests, decisions)
    ).to.be.revertedWith("Batch too large");
  });
});
