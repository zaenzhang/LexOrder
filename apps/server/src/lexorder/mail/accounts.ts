import { z } from "zod";
import { ApiError } from "../../errors.js";
import { OAuthVault, oauthVaultPath, vaultLock } from "../../file-storage/oauth/vault.js";
import type { ServerConfig } from "../../types.js";
import {
  MailAccountInputSchema, MailAccountSecretSchema, accountSummary, createAccount,
  type MailAccountInput, type MailAccountSecret, type MailAccountSummary,
} from "./runtime.js";

const accountsSchema = z.array(MailAccountSecretSchema).max(100).refine(
  accounts => new Set(accounts.map(account => account.id)).size === accounts.length,
);
const entry = "lexorder.mail.accounts.v1";

/** Host mailbox accounts use the established encrypted vault outside case materials. */
export function createMailAccounts(config: Pick<ServerConfig, "configPath">) {
  const vault = new OAuthVault(oauthVaultPath(config));
  const lockKey = vault.path + ":" + entry;
  const read = async () => {
    await vault.ready();
    return await vault.getEntry(entry, accountsSchema) ?? [];
  };
  return {
    async list(): Promise<MailAccountSummary[]> { return (await read()).map(accountSummary); },
    async resolve(id: string): Promise<MailAccountSecret> {
      const account = (await read()).find(item => item.id === id);
      if (!account) throw new ApiError(404, "lexorder_mail_account", "邮箱账号不存在或已移除，请重新选择账号。");
      return account;
    },
    async save(input: MailAccountInput) {
      const parsed = MailAccountInputSchema.parse(input);
      return vaultLock(lockKey, async () => {
        const accounts = await read();
        const previous = parsed.id ? accounts.find(item => item.id === parsed.id) : undefined;
        if (parsed.id && !previous) throw new ApiError(404, "lexorder_mail_account", "要更新的邮箱账号已移除，请重新加载。");
        const account = createAccount(parsed, previous);
        const next = accounts.filter(item => item.id !== account.id).concat(account);
        await vault.setEntry(entry, accountsSchema, accountsSchema.parse(next));
        return accountSummary(account);
      });
    },
    async remove(id: string) {
      return vaultLock(lockKey, async () => {
        const accounts = await read();
        await vault.setEntry(entry, accountsSchema, accounts.filter(item => item.id !== id));
        return { removed: true };
      });
    },
  };
}
