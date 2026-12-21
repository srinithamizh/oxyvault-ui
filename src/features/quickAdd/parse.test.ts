import { parseMessage } from "./parse";
import { testSources } from "@/test/fixtures/sources";
import { testPaymentMethods } from "@/test/fixtures/paymentMethods";

const categories = [
  { id: "c1", name: "Food", type: "expense" },
  { id: "c2", name: "Salary", type: "income" },
  { id: "c3", name: "Fuel", type: "expense" },
] as const;
const parse = (text: string) => parseMessage(text, testSources, testPaymentMethods, [...categories]);

it("extracts cash, category and INR amounts including grouped paise", () => {
  expect(parse("Petrol ₹1,000.50 cash")).toEqual({
    amount: "1000.50", sourceId: "s-3", paymentId: "", description: "Petrol", type: "expense", categoryId: "c3",
  });
  expect(parse("Coffee 120")).toMatchObject({ description: "Coffee", categoryId: "c1", sourceId: "" });
  expect(parse("Paid Rs. 400 for lunch")).toMatchObject({ amount: "400", description: "Lunch" });
});

it("matches a bank, method and income category without guessing between accounts", () => {
  expect(parse("Received salary 1,50,000 HDFC Bank")).toMatchObject({
    amount: "150000", type: "income", categoryId: "c2", sourceId: "s-1", paymentId: "", description: "Salary",
  });
  expect(parse("Spent 500 for lunch using HDFC UPI")).toMatchObject({ sourceId: "s-1", description: "Lunch", paymentId: "m-1" });
  expect(parseMessage("Spent 500 for lunch using HDFC UPI", [testSources[0]], testPaymentMethods, [...categories]))
    .toEqual({ sourceId: "s-1", paymentId: "m-1", categoryId: "c1", description: "Lunch", type: "expense", amount: "500" });
});

it.each(["Lunch", "Lunch 100 tea 50", "Food 3.999", "Coffee -12", "Food 100,00", "Food 0", "Milk .50", "Food 2k", "Food 1 lakh"])(
  "requires an explicit amount for %s", text => expect(parse(text).amount).toBe(""),
);

it("supports a custom category keyword and leaves unknown categories blank", () => {
  expect(parse("Canteen 55").categoryId).toBe("");
  expect(parseMessage("Canteen 55", [], [], [...categories], new Map([["canteen", "c1"]])).categoryId).toBe("c1");
});

it("requires review for conflicting cash and electronic methods", () => {
  expect(parse("Coffee 100 cash UPI")).toMatchObject({ sourceId: "", paymentId: "" });
  expect(parse("Lunch -₹50").amount).toBe("");
});

it("infers the type from a custom income shortcut", () => {
  expect(parseMessage("Acme 2000 cash", testSources, testPaymentMethods, [...categories], new Map([["acme", "c2"]])))
    .toMatchObject({ type: "income", categoryId: "c2" });
});

it("uses the bank for an issuer shortcut and keeps the purchase description clean", () => {
  expect(parse("spent 6500 HDFC UPI for Sintax tank")).toEqual({
    type: "expense", amount: "6500", sourceId: "s-1", paymentId: "m-1", description: "Sintax tank", categoryId: "",
  });
  expect(parse("spent 6500 HDFC Regalia for Sintax tank")).toMatchObject({
    sourceId: "s-2", description: "Sintax tank",
  });
});

it("asks for the account when two banks share a shortcut but still removes it from the description", () => {
  const accounts = [...testSources, { ...testSources[0], id: "second", name: "HDFC Savings" }];
  expect(parseMessage("spent 6500 hdfc UPI for Sintax tank", accounts, testPaymentMethods, [...categories]))
    .toMatchObject({ sourceId: "", paymentId: "m-1", description: "Sintax tank" });
});
