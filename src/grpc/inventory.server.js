import path from "node:path";
import { fileURLToPath } from "node:url";
import grpc from "@grpc/grpc-js";
import protoLoader from "@grpc/proto-loader";
import db from "../db/database.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROTO_PATH = path.join(__dirname, "inventory.proto");
const GRPC_PORT = process.env.GRPC_PORT || 50051;
const GRPC_BIND_ADDR = process.env.GRPC_BIND_ADDR || `0.0.0.0:${GRPC_PORT}`;
// تحميل ملف .proto (defaults: true مهم لأن proto3 يحذف القيم الافتراضية مثل 0 و false)
const packageDef = protoLoader.loadSync(PROTO_PATH, {
  keepCase: false, // يحول product_id تلقائياً إلى productId في JavaScript
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});

const proto = grpc.loadPackageDefinition(packageDef).inventory;

// تنفيذ الدالة المعرّفة في العقد: CheckStock
function checkStock(call, callback) {
  const { productId, quantity } = call.request;

  console.log(
    `[gRPC Inventory Server] CheckStock called: productId=${productId}, quantity=${quantity}`,
  );

  if (quantity <= 0) {
    return callback({
      code: grpc.status.INVALID_ARGUMENT,
      message: "Quantity must be greater than 0",
    });
  }

  const product = db
    .prepare("SELECT id, name, stock FROM products WHERE id = ?")
    .get(productId);

  if (!product) {
    return callback({
      code: grpc.status.NOT_FOUND,
      message: `Product with ID ${productId} does not exist`,
    });
  }

  const available = product.stock >= quantity;

  callback(null, {
    available,
    currentStock: product.stock,
    productName: product.name,
    message: available
      ? "Stock is sufficient"
      : `Insufficient stock. Requested ${quantity}, available ${product.stock}`,
  });
}

const server = new grpc.Server();
server.addService(proto.InventoryService.service, { CheckStock: checkStock });

// createInsecure() للتجربة المحلية فقط؛ في الإنتاج يُستخدم TLS (تشفير)
server.bindAsync(
  GRPC_BIND_ADDR,
  grpc.ServerCredentials.createInsecure(),
  (err, port) => {
    if (err) {
      console.error("Failed to start gRPC Inventory Server:", err.message);
      process.exit(1);
    }

    console.log(
      `gRPC Inventory Microservice running on ${GRPC_BIND_ADDR} (port ${port})`,
    );
  },
);
