import { ApiError } from "../../errors.js";
import { formatCnAmount, roundFen, yuanToFen } from "../calc/cn-amount.js";
import { BillingMoneySchema } from "./schema.js";

export const minor = (value: string): bigint => yuanToFen(BillingMoneySchema.parse(value));
export const decimal = (value: bigint): string => formatCnAmount(value).yuan;
export const sumMoney = (values: readonly string[]): bigint => values.reduce((sum, value) => sum + minor(value), 0n);
export const positiveMoney = (value: string): bigint => {
  const amount = minor(value);
  if (amount <= 0n) throw new ApiError(400, "billing_amount", "金额须大于零。");
  return amount;
};
export const percentageMoney = (amount: bigint, rateBps: number): bigint => roundFen(amount * BigInt(rateBps), 10000n);
export const nonnegative = (amount: bigint): bigint => amount < 0n ? 0n : amount;
export const rateLabel = (rateBps: number): string => `${rateBps / 100}%`;

