// src/components/MintCard.tsx
import React, { useState } from "react";
import { useWriteContract, usePublicClient } from "wagmi";
import { cardFactoryAbi } from "../abi/CardFactory";
import { CARD_FACTORY_ADDRESS } from "../utils/constants";
import { Loader2, CheckCircle } from "lucide-react";

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForReceiptWithPolling(publicClient: any, hash: `0x${string}`, {
  interval = 2000,
  timeout = 120_000,
} = {}) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const receipt = await publicClient.getTransactionReceipt({ hash });
      if (receipt) return receipt;
    } catch (err: any) {
      console.error("getTransactionReceipt error:", err);
      // propagate RPC errors (like 400) up
      if (String(err).includes("400")) throw err;
    }
    await sleep(interval);
  }
  throw new Error("Timeout waiting for tx receipt");
}

export const MintCard: React.FC = () => {
  const [cardName, setCardName] = useState("");
  const [busy, setBusy] = useState(false);
  const [successHash, setSuccessHash] = useState<`0x${string}` | null>(null);
  const [error, setError] = useState<string | null>(null);

  const publicClient = usePublicClient();
  const { writeContractAsync } = useWriteContract();

  const handleMint = async () => {

    
    setError(null);
    if (!cardName.trim()) return setError("Enter a card name");
    setBusy(true);
    try {
      const txResponse = await writeContractAsync({
        address: CARD_FACTORY_ADDRESS as `0x${string}`,
        abi: cardFactoryAbi,
        functionName: "mintCard",
        args: [cardName],
      });

      // normalize tx hash
      const rawHash =
        typeof txResponse === "string"
          ? txResponse
          : (txResponse as any)?.hash ?? (txResponse as any)?.transactionHash;

      if (!rawHash) throw new Error("No tx hash returned from writeContract");
      const txHash = (rawHash as string).startsWith("0x")
        ? (rawHash as `0x${string}`)
        : (`0x${rawHash}` as `0x${string}`);

      console.log("writeContract data:", txHash);

      // WAIT for receipt (polling) — this will surface RPC errors immediately
      const receipt = await waitForReceiptWithPolling(publicClient, txHash, {
        interval: 2000,
        timeout: 120_000,
      });

      console.log("tx receipt:", receipt);
      if ((receipt as any).status === 0) {
        setError("Transaction reverted on-chain.");
      } else {
        setSuccessHash(txHash);
        // notify cards list to refresh (MyCards listens to this)
        window.dispatchEvent(new Event("cardMinted"));
      }
    } catch (err: any) {
      console.error("Mint flow error:", err);
      setError(err?.message ?? String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-slate-800 rounded-xl p-6 shadow-xl border border-slate-700">
      <h3 className="text-white mb-3">Mint a Card</h3>

      <input
        value={cardName}
        onChange={(e) => setCardName(e.target.value)}
        placeholder="Card name"
        className="w-full p-2 mb-3 rounded bg-slate-700 text-white"
      />

      <button
        onClick={handleMint}
        disabled={busy}
        className={`px-4 py-2 rounded ${busy ? "bg-gray-500" : "bg-indigo-600"}`}
      >
        {busy ? (
          <span className="flex items-center gap-2">
            <Loader2 className="animate-spin" /> Minting...
          </span>
        ) : (
          "Mint"
        )}
      </button>

      {successHash && (
        <div className="mt-3 text-green-300 flex items-center gap-2">
          <CheckCircle /> Mint confirmed — {String(successHash).slice(0, 18)}...
        </div>
      )}

      {error && <div className="mt-3 text-red-300">Error: {error}</div>}
    </div>
  );
};
