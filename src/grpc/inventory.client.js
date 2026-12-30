import path from "node:path";
import { fileURLToPath } from "node:url";
import grpc from "@grpc/grpc-js";
import protoLoader from "@grpc/proto-loader";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROTO_PATH = path.join(__dirname, "inventory.proto");

const GRPC_INVENTORY_ADDR =
  process.env.GRPC_INVENTORY_ADDR || "localhost:50051";

const packageDef = protoLoader.loadSync(PROTO_PATH, {
  keepCase: false,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});

const proto = grpc.loadPackageDefinition(packageDef).inventory;

const client = new proto.InventoryService(
  GRPC_INVENTORY_ADDR,
  grpc.credentials.createInsecure(),
);

export function checkStockViaGrpc(productId, quantity) {
  return new Promise((resolve, reject) => {
    // مهلة قصوى ثانيتين (Deadline) لحماية السيرفر من التعليق
    const deadline = new Date(Date.now() + 2000);

    client.CheckStock(
      { productId, quantity },
      { deadline },
      (err, response) => {
        if (err) return reject(err);
        resolve(response);
      },
    );
  });
}
