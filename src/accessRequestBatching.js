import { BrowserProvider, getAddress } from "ethers";
import { makeContract } from "./contract";

const ACCESS_REQUEST_BATCH_REASON = "Medical record access request";
const ACCESS_REQUEST_VALIDITY_SECONDS = 30 * 24 * 60 * 60;

function getEthereumProvider() {
  if (!window.ethereum) {
    throw new Error("Install or unlock a browser wallet such as MetaMask to use on-chain consent.");
  }
  return window.ethereum;
}

export async function connectAccessRequestContract(expectedWalletAddress) {
  if (!expectedWalletAddress) {
    throw new Error("This account has no linked wallet address.");
  }

  const ethereum = getEthereumProvider();
  await ethereum.request({ method: "eth_requestAccounts" });
  const provider = new BrowserProvider(ethereum);
  const signer = await provider.getSigner();
  const signerAddress = getAddress(await signer.getAddress());

  if (signerAddress !== getAddress(expectedWalletAddress)) {
    throw new Error("Connect the wallet linked to your signed-in account.");
  }

  const contract = makeContract(signer);
  if (!contract) {
    throw new Error("Set VITE_CONTRACT_ADDRESS to the deployed HealthCarePlatform address.");
  }

  return { contract, signerAddress };
}

export async function loadPendingOnChainAccessRequests(contract, patientAddress) {
  const requestIds = await contract.getPatientRequestIds(patientAddress);
  const requests = await Promise.all(
    requestIds.map(async (requestId) => {
      const request = await contract.getAccessRequest(requestId);
      return {
        id: request.id.toString(),
        doctor: request.doctor,
        reason: request.reason,
        status: Number(request.status),
        requestedAt: Number(request.requestedAt)
      };
    })
  );

  return requests.filter((request) => request.status === 0);
}

export async function submitOnChainAccessRequestBatch(contract, patientAddresses) {
  const maximum = Number(await contract.MAX_ACCESS_REQUEST_BATCH_SIZE());
  const normalizedAddresses = patientAddresses.map((address) => getAddress(address));

  if (normalizedAddresses.length === 0) {
    throw new Error("Select at least one patient.");
  }
  if (normalizedAddresses.length > maximum) {
    throw new Error(`Select no more than ${maximum} patients per batch.`);
  }
  if (new Set(normalizedAddresses).size !== normalizedAddresses.length) {
    throw new Error("A patient can only appear once in a batch.");
  }

  const transaction = await contract.requestRecordAccessBatchWithPolicy(
    normalizedAddresses,
    ACCESS_REQUEST_BATCH_REASON,
    ACCESS_REQUEST_VALIDITY_SECONDS
  );
  return transaction.wait();
}

export async function submitOnChainAccessResponseBatch(contract, decisions) {
  const maximum = Number(await contract.MAX_ACCESS_REQUEST_BATCH_SIZE());
  const requestIds = decisions.map((decision) => String(decision.requestId));
  const approvals = decisions.map((decision) => Boolean(decision.approve));

  if (requestIds.length === 0) {
    throw new Error("Select at least one request.");
  }
  if (requestIds.length > maximum) {
    throw new Error(`Select no more than ${maximum} requests per batch.`);
  }
  if (new Set(requestIds).size !== requestIds.length) {
    throw new Error("A request can only appear once in a batch.");
  }

  const transaction = await contract.respondToAccessRequests(requestIds, approvals);
  return transaction.wait();
}
