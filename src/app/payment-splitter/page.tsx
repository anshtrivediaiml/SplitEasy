"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence, Variants, PanInfo } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import {
  UserPlus,
  Receipt,
  Calculator,
  Trash2,
  Users,
  ArrowRight,
  X,
  Edit,
  Check,
  History,
  QrCode,
  DollarSign,
  Download,
  Settings,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import QRCode from "qrcode";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

interface Person {
  id: string;
  name: string;
  color: string;
  group_id?: string;
}

interface SplitInfo {
  personId: string;
  type: "equal" | "amount" | "percentage";
  value?: number;
}

interface Expense {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  splitInfo: SplitInfo[];
  date: Date;
  group_id?: string;
  payment_method?: string;
  notes?: string;
  currency?: string;
}

interface Settlement {
  id?: string;
  from: string;
  to: string;
  amount: number;
  completed?: boolean;
  completed_at?: Date;
}

const COLORS = [
  "bg-emerald-500",
  "bg-blue-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-violet-500",
  "bg-cyan-500",
  "bg-orange-500",
  "bg-pink-500",
];

// Fallback rates (1 unit of currency = X INR) - used if API fails
const FALLBACK_EXCHANGE_RATES: Record<string, number> = {
  USD: 83.50,
  EUR: 91.00,
  GBP: 106.00,
  INR: 1,
  AED: 22.70,
  SGD: 62.00,
  JPY: 0.56,
  CAD: 60.00,
  AUD: 54.00,
};

export default function PaymentSplitterPage() {
  const [groupId, setGroupId] = useState<string | null>(null);
  const [groupCode, setGroupCode] = useState<string>("");
  const [people, setPeople] = useState<Person[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [newPersonName, setNewPersonName] = useState("");
  const [isAddPersonOpen, setIsAddPersonOpen] = useState(false);
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [isEditExpenseOpen, setIsEditExpenseOpen] = useState(false);
  const [isSettlementHistoryOpen, setIsSettlementHistoryOpen] = useState(false);
  const [isQRCodeOpen, setIsQRCodeOpen] = useState(false);
  const [isCurrencyConverterOpen, setIsCurrencyConverterOpen] = useState(false);
  const [qrCodeUrl, setQRCodeUrl] = useState("");
  const [isJoiningGroup, setIsJoiningGroup] = useState(false);
  const [joinGroupName, setJoinGroupName] = useState("");
  const [joinGroupCode, setJoinGroupCode] = useState("");
  const [joinUserName, setJoinUserName] = useState("");
  const [settlementToConfirm, setSettlementToConfirm] = useState<Settlement | null>(null);
  const [settlementDragProgress, setSettlementDragProgress] = useState<Record<string, number>>({});
  const [isGroupSettingsOpen, setIsGroupSettingsOpen] = useState(false);
  const [groupName, setGroupName] = useState("My Group");
  const [groupNameInput, setGroupNameInput] = useState("My Group");
  const [defaultCurrency, setDefaultCurrency] = useState<string>("INR");
  const [roundingStep, setRoundingStep] = useState<1 | 5 | 10>(1);

  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [expenseDescription, setExpenseDescription] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expensePaidBy, setExpensePaidBy] = useState("");
  const [expenseSplitInfo, setExpenseSplitInfo] = useState<SplitInfo[]>([]);
  const [splitMode, setSplitMode] = useState<"equal" | "custom">("equal");
  const [expensePaymentMethod, setExpensePaymentMethod] = useState("");
  const [expenseNotes, setExpenseNotes] = useState("");
  const [expenseCurrency, setExpenseCurrency] = useState("INR");

  const [currencyAmount, setCurrencyAmount] = useState("");
  const [fromCurrency, setFromCurrency] = useState("USD");
  const [toCurrency, setToCurrency] = useState("INR");
  const [convertedAmount, setConvertedAmount] = useState<number | null>(null);
  const [exchangeRates, setExchangeRates] = useState<Record<string, number>>(FALLBACK_EXCHANGE_RATES);
  const [ratesLoading, setRatesLoading] = useState(true);
  const [ratesLastUpdated, setRatesLastUpdated] = useState<Date | null>(null);

  // Fetch live exchange rates on mount
  useEffect(() => {
    const fetchExchangeRates = async () => {
      setRatesLoading(true);
      try {
        // Using exchangerate-api.com free tier (base INR)
        const response = await fetch("https://api.exchangerate-api.com/v4/latest/INR");
        if (!response.ok) throw new Error("Failed to fetch rates");
        const data = await response.json();
        
        // Convert rates: API gives "1 INR = X foreign", we need "1 foreign = X INR"
        const ratesInINR: Record<string, number> = { INR: 1 };
        for (const [currency, rate] of Object.entries(data.rates)) {
          if (typeof rate === "number" && rate > 0) {
            ratesInINR[currency] = 1 / rate;
          }
        }
        
        setExchangeRates(ratesInINR);
        setRatesLastUpdated(new Date());
        console.log("Live exchange rates loaded:", ratesInINR);
      } catch (err) {
        console.error("Failed to fetch exchange rates, using fallback:", err);
        setExchangeRates(FALLBACK_EXCHANGE_RATES);
      } finally {
        setRatesLoading(false);
      }
    };

    fetchExchangeRates();
    // Refresh rates every 30 minutes
    const intervalId = setInterval(fetchExchangeRates, 30 * 60 * 1000);
    return () => clearInterval(intervalId);
  }, []);

  useEffect(() => {
    console.log("Initializing group...");
    initializeGroup();
  }, []);

  useEffect(() => {
    if (!groupId) return;

    // Subscribe to realtime changes for this group
    const unsubscribe = subscribeToChanges();

    // Fallback: also poll periodically in case Realtime isn't configured correctly
    const intervalId = window.setInterval(() => {
      loadGroupData(groupId);
    }, 5000);

    return () => {
      if (unsubscribe) unsubscribe();
      window.clearInterval(intervalId);
    };
  }, [groupId]);

  // Keep expense default currency in sync with group setting
  useEffect(() => {
    setExpenseCurrency(defaultCurrency);
  }, [defaultCurrency]);

  const initializeGroup = async () => {
    console.log("Window location:", window.location.href);
    console.log("Full search params:", window.location.search);
    
    const urlParams = new URLSearchParams(window.location.search);
    console.log("All URL params:", Array.from(urlParams.entries()));
    
    const code = urlParams.get("group");
    console.log("Raw group code from URL:", code);
    
    // Trim and normalize the code
    const normalizedCode = code ? code.trim().toUpperCase() : null;
    console.log("Normalized group code:", normalizedCode);

    if (normalizedCode) {
      await joinGroup(normalizedCode);
    } else {
      await createGroup();
    }
  };

  const createGroup = async () => {
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    console.log("Creating new group with code:", code);
    const { data, error } = await supabase
      .from("groups")
      .insert({ name: groupName, code })
      .select()
      .single();

    console.log("Supabase create group response - data:", data, "error:", error);

    if (error) {
      console.log("Error creating group:", error);
      toast.error("Failed to create group");
      return;
    }

    console.log("Created group:", data);
    setGroupId(data.id);
    setGroupCode(code);
    if (data.name) {
      setGroupName(data.name);
      setGroupNameInput(data.name);
    }
    loadGroupData(data.id);
  };

  const joinGroup = async (code: string) => {
    console.log("Attempting to join group with code:", code);
    
    // First, let's see what groups exist in the database
    const { data: allGroups, error: allGroupsError } = await supabase
      .from("groups")
      .select("code,id,name");
    
    console.log("All groups in database:", allGroups, "error:", allGroupsError);
    
    // Now try to find the specific group
    const { data, error } = await supabase
      .from("groups")
      .select()
      .ilike("code", code) // Use ilike for case-insensitive search
      .single();

    console.log("Supabase response - data:", data, "error:", error);

    if (error || !data) {
      console.log("Group not found, error:", error);
      toast.error("Group not found");
      await createGroup();
      return;
    }

    console.log("Found group:", data);
    // Set joining state to show the name input dialog
    setIsJoiningGroup(true);
    setJoinGroupName(data.name);
    if (data.name) {
      setGroupName(data.name);
      setGroupNameInput(data.name);
    }
    setJoinGroupCode(code);
    // We'll set the group ID and load data after the user enters their name
  };

  const completeJoinGroup = async (userName: string) => {
    if (!joinGroupCode) return;

    console.log("Completing join with code:", joinGroupCode);
    
    // Use case-insensitive search for the group
    const { data, error } = await supabase
      .from("groups")
      .select()
      .ilike("code", joinGroupCode)
      .single();

    console.log("Supabase find group response - data:", data, "error:", error);

    if (error || !data) {
      console.log("Group not found during completion, error:", error);
      toast.error("Group not found");
      return;
    }

    setGroupId(data.id);
    setGroupCode(joinGroupCode);
    
    // Add the user to the group
    const colorIndex = Math.floor(Math.random() * COLORS.length);
    const { data: personData, error: personError } = await supabase
      .from("people")
      .insert({
        group_id: data.id,
        name: userName,
        color: COLORS[colorIndex],
      })
      .select()
      .single();

    console.log("Supabase add person response - data:", personData, "error:", personError);

    if (personError) {
      console.log("Error adding person to group:", personError);
      toast.error("Failed to add you to the group");
      return;
    }

    toast.success(`Welcome to the group, ${userName}!`);
    setIsJoiningGroup(false);
    setJoinUserName("");
    loadGroupData(data.id);
  };

  const loadGroupData = async (gId: string) => {
    console.log("Loading group data for ID:", gId);
    const { data: peopleData } = await supabase
      .from("people")
      .select()
      .eq("group_id", gId);

    const { data: expensesData } = await supabase
      .from("expenses")
      .select("*, expense_splits(*)")
      .eq("group_id", gId);

    const { data: settlementsData } = await supabase
      .from("settlements")
      .select()
      .eq("group_id", gId);

    if (peopleData) {
      console.log("Loaded people:", peopleData);
      setPeople(
        peopleData.map((p) => ({
          id: p.id,
          name: p.name,
          color: p.color,
          group_id: p.group_id,
        }))
      );
    }

    if (expensesData) {
      console.log("Loaded expenses:", expensesData);
      setExpenses(
        expensesData.map((e) => ({
          id: e.id,
          description: e.description,
          amount: parseFloat(e.amount),
          paidBy: e.paid_by,
          splitInfo: e.expense_splits.map((s: any) => ({
            personId: s.person_id,
            type: s.split_type,
            value: s.split_value ? parseFloat(s.split_value) : undefined,
          })),
          date: new Date(e.date),
          group_id: e.group_id,
          payment_method: e.payment_method,
          notes: e.notes,
          currency: e.currency || "INR",
        }))
      );
    }

    if (settlementsData) {
      console.log("Loaded settlements:", settlementsData);
      setSettlements(
        settlementsData.map((s) => ({
          id: s.id,
          from: s.from_person,
          to: s.to_person,
          amount: parseFloat(s.amount),
          completed: s.completed,
          completed_at: s.completed_at ? new Date(s.completed_at) : undefined,
        }))
      );
    }
  };

  const subscribeToChanges = () => {
    if (!groupId) return;

    const peopleChannel = supabase
      .channel(`people_changes_${groupId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "people", filter: `group_id=eq.${groupId}` },
        () => loadGroupData(groupId)
      )
      .subscribe();

    const expensesChannel = supabase
      .channel(`expenses_changes_${groupId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expenses", filter: `group_id=eq.${groupId}` },
        () => loadGroupData(groupId)
      )
      .subscribe();

    const settlementsChannel = supabase
      .channel(`settlements_changes_${groupId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "settlements", filter: `group_id=eq.${groupId}` },
        () => loadGroupData(groupId)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(peopleChannel);
      supabase.removeChannel(expensesChannel);
      supabase.removeChannel(settlementsChannel);
    };
  };

  const addPerson = async () => {
    if (newPersonName.trim() && groupId) {
      const colorIndex = people.length % COLORS.length;
      const { data, error } = await supabase
        .from("people")
        .insert({
          group_id: groupId,
          name: newPersonName.trim(),
          color: COLORS[colorIndex],
        })
        .select()
        .single();

      if (error) {
        toast.error("Failed to add person");
        return;
      }

      setNewPersonName("");
      setIsAddPersonOpen(false);
      toast.success(`${data.name} added!`);
    }
  };

  const removePerson = async (id: string) => {
    const { error } = await supabase.from("people").delete().eq("id", id);

    if (error) {
      toast.error("Failed to remove person");
      return;
    }

    setPeople((prev) => prev.filter((p) => p.id !== id));
    toast.success("Person removed");
  };

  const openEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setExpenseDescription(expense.description);
    setExpenseAmount(expense.amount.toString());
    setExpensePaidBy(expense.paidBy);
    setExpenseSplitInfo(expense.splitInfo);
    setSplitMode(expense.splitInfo.every((s) => s.type === "equal") ? "equal" : "custom");
    setExpensePaymentMethod(expense.payment_method || "");
    setExpenseNotes(expense.notes || "");
    setExpenseCurrency(expense.currency || "INR");
    setIsEditExpenseOpen(true);
  };

  const addOrUpdateExpense = async () => {
    if (
      !expenseDescription.trim() ||
      !parseFloat(expenseAmount) ||
      !expensePaidBy ||
      expenseSplitInfo.length === 0 ||
      !groupId
    ) {
      toast.error("Please fill all fields");
      return;
    }

    const expenseData = {
      group_id: groupId,
      description: expenseDescription.trim(),
      amount: parseFloat(expenseAmount),
      paid_by: expensePaidBy,
      date: new Date().toISOString(),
      payment_method: expensePaymentMethod || null,
      notes: expenseNotes || null,
      currency: expenseCurrency || "INR",
    };

    if (editingExpense) {
      const { error: expenseError } = await supabase
        .from("expenses")
        .update(expenseData)
        .eq("id", editingExpense.id);

      if (expenseError) {
        toast.error("Failed to update expense");
        return;
      }

      await supabase.from("expense_splits").delete().eq("expense_id", editingExpense.id);

      const splits = expenseSplitInfo.map((s) => ({
        expense_id: editingExpense.id,
        person_id: s.personId,
        split_type: s.type,
        split_value: s.value,
      }));

      await supabase.from("expense_splits").insert(splits);

      toast.success("Expense updated!");
    } else {
      const { data: expense, error: expenseError } = await supabase
        .from("expenses")
        .insert(expenseData)
        .select()
        .single();

      if (expenseError || !expense) {
        toast.error("Failed to add expense");
        return;
      }

      const splits = expenseSplitInfo.map((s) => ({
        expense_id: expense.id,
        person_id: s.personId,
        split_type: s.type,
        split_value: s.value,
      }));

      await supabase.from("expense_splits").insert(splits);

      toast.success("Expense added!");
    }

    resetExpenseForm();
  };

  const resetExpenseForm = () => {
    setExpenseDescription("");
    setExpenseAmount("");
    setExpensePaidBy("");
    setExpenseSplitInfo([]);
    setSplitMode("equal");
    setExpensePaymentMethod("");
    setExpenseNotes("");
    setExpenseCurrency("INR");
    setEditingExpense(null);
    setIsAddExpenseOpen(false);
    setIsEditExpenseOpen(false);
  };

  const removeExpense = async (id: string) => {
    const { error } = await supabase.from("expenses").delete().eq("id", id);

    if (error) {
      toast.error("Failed to remove expense");
      return;
    }

    setExpenses((prev) => prev.filter((e) => e.id !== id));
    toast.success("Expense removed");
  };

  const toggleSplitPerson = (personId: string) => {
    setExpenseSplitInfo((prev) => {
      const exists = prev.find((s) => s.personId === personId);
      if (exists) {
        return prev.filter((s) => s.personId !== personId);
      } else {
        return [...prev, { personId, type: "equal" }];
      }
    });
  };

  const updateSplitInfo = (
    personId: string,
    type: "equal" | "amount" | "percentage",
    value?: number
  ) => {
    setExpenseSplitInfo((prev) =>
      prev.map((s) => (s.personId === personId ? { ...s, type, value } : s))
    );
  };

  const selectAllForSplit = () => {
    setExpenseSplitInfo(people.map((p) => ({ personId: p.id, type: "equal" as const })));
  };

  const calculateSettlements = (): Settlement[] => {
    const balances: Record<string, number> = {};

    people.forEach((p) => {
      balances[p.id] = 0;
    });

    expenses.forEach((expense) => {
      const currency = expense.currency || "INR";
      // exchangeRates stores: 1 unit of currency = X INR
      const rate = exchangeRates[currency] || 1;
      const amountInINR = expense.amount * rate;
      
      balances[expense.paidBy] += amountInINR;

      const equalSplits = expense.splitInfo.filter((s) => s.type === "equal");
      const customSplits = expense.splitInfo.filter((s) => s.type !== "equal");

      let customTotal = 0;
      customSplits.forEach((s) => {
        if (s.type === "amount" && s.value) {
          const valueInINR = s.value * rate;
          customTotal += valueInINR;
          balances[s.personId] -= valueInINR;
        } else if (s.type === "percentage" && s.value) {
          const amt = (amountInINR * s.value) / 100;
          customTotal += amt;
          balances[s.personId] -= amt;
        }
      });

      if (equalSplits.length > 0) {
        const remainingAmount = amountInINR - customTotal;
        const splitAmount = remainingAmount / equalSplits.length;
        equalSplits.forEach((s) => {
          balances[s.personId] -= splitAmount;
        });
      }
    });

    const debtors: { id: string; amount: number }[] = [];
    const creditors: { id: string; amount: number }[] = [];

    Object.entries(balances).forEach(([id, balance]) => {
      if (balance < -0.01) {
        debtors.push({ id, amount: -balance });
      } else if (balance > 0.01) {
        creditors.push({ id, amount: balance });
      }
    });

    const settlementList: Settlement[] = [];

    debtors.sort((a, b) => b.amount - a.amount);
    creditors.sort((a, b) => b.amount - a.amount);

    let i = 0;
    let j = 0;

    while (i < debtors.length && j < creditors.length) {
      const amount = Math.min(debtors[i].amount, creditors[j].amount);

      if (amount > 0.01) {
        // Base rounding to 2 decimal places
        let roundedAmount = Math.round(amount * 100) / 100;
        // Apply rupee-level rounding rule (1 / 5 / 10)
        if (roundingStep && roundingStep !== 1) {
          roundedAmount = Math.round(roundedAmount / roundingStep) * roundingStep;
        }

        settlementList.push({
          from: debtors[i].id,
          to: creditors[j].id,
          amount: roundedAmount,
        });
      }

      debtors[i].amount -= amount;
      creditors[j].amount -= amount;

      if (debtors[i].amount < 0.01) i++;
      if (creditors[j].amount < 0.01) j++;
    }

    return settlementList;
  };

  const markSettlementComplete = async (settlement: Settlement) => {
    if (!groupId) return;

    const { error } = await supabase.from("settlements").insert({
      group_id: groupId,
      from_person: settlement.from,
      to_person: settlement.to,
      amount: settlement.amount,
      completed: true,
      completed_at: new Date().toISOString(),
    });

    if (error) {
      toast.error("Failed to mark settlement");
      return;
    }

    toast.success("Settlement marked as complete!");
    loadGroupData(groupId);
  };

  const generateQRCode = async () => {
    // Use the current site origin (or an optional explicit base URL) so QR works for both
    // local development (localhost / ngrok) and production (Netlify domain).
    const baseUrl =
      (typeof window !== "undefined" ? window.location.origin : "") ||
      process.env.NEXT_PUBLIC_BASE_URL ||
      "";

    const url = `${baseUrl}/payment-splitter?group=${groupCode}`;
    console.log("Generating QR code with URL:", url);
    console.log("Current group code:", groupCode);
    console.log("Group code length:", groupCode?.length);
    console.log("Group code chars:", groupCode?.split(''));
    
    // Validate that we have a group code
    if (!groupCode) {
      toast.error("No group code available. Please create a group first.");
      return;
    }
    
    try {
      const qrDataUrl = await QRCode.toDataURL(url);
      setQRCodeUrl(qrDataUrl);
      setIsQRCodeOpen(true);
    } catch (err) {
      console.error("QR code generation error:", err);
      toast.error("Failed to generate QR code");
    }
  };

  const convertCurrency = () => {
    const amount = parseFloat(currencyAmount);
    if (isNaN(amount)) {
      toast.error("Invalid amount");
      return;
    }

    // exchangeRates stores: 1 unit of currency = X INR
    // To convert: first convert to INR, then convert to target currency
    const fromRate = exchangeRates[fromCurrency] || 1;
    const toRate = exchangeRates[toCurrency] || 1;
    // amount in fromCurrency -> INR -> toCurrency
    const amountInINR = amount * fromRate;
    const result = amountInINR / toRate;
    setConvertedAmount(result);
  };

  // Helper to know if a calculated settlement has already been marked as completed in DB
  const isSettlementCompleted = (settlement: Settlement) =>
    settlements.some(
      (s) =>
        s.completed &&
        s.from === settlement.from &&
        s.to === settlement.to &&
        Math.abs(s.amount - settlement.amount) < 0.01
    );

  const exportToExcel = () => {
    if (expenses.length === 0) {
      toast.error("No expenses to export");
      return;
    }

    const expenseData = expenses.map((expense) => {
      const payer = getPersonById(expense.paidBy);
      const splitWith = expense.splitInfo.map((s) => getPersonById(s.personId)?.name).join(", ");
      
      // Ensure amount is properly formatted as a number
      const cleanAmount = Number(expense.amount);
      const formattedAmount = isNaN(cleanAmount) ? 0 : Number(cleanAmount.toFixed(2));
      
      // Sanitize strings to prevent HTML entity encoding issues
      const sanitizeString = (str: string) => String(str).replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>');
      
      return {
        Date: sanitizeString(new Date(expense.date).toLocaleDateString('en-US')),
        Description: sanitizeString(expense.description), 
        Amount: formattedAmount,
        Currency: sanitizeString(expense.currency || "INR"),
        "Paid By": sanitizeString(payer?.name || ""),
        "Split With": sanitizeString(splitWith),
        "Payment Method": sanitizeString(expense.payment_method || "N/A"),
        Notes: sanitizeString(expense.notes || "N/A"),
      };
    });

    const pendingSettlementsForReport = currentSettlements.filter(
      (settlement) => !isSettlementCompleted(settlement)
    );

    // Helper for report amounts in default currency
    const getReportCurrencySymbol = (): string => {
      const symbols: Record<string, string> = { INR: "Rs.", USD: "$", EUR: "€", GBP: "£", AED: "AED", SGD: "S$", JPY: "¥", CAD: "C$", AUD: "A$" };
      return symbols[defaultCurrency] || defaultCurrency;
    };
    const convertForReport = (amountInINR: number): number => {
      const rate = exchangeRates[defaultCurrency] || 1;
      return amountInINR / rate;
    };

    const settlementData = pendingSettlementsForReport.map((settlement) => {
      const fromPerson = getPersonById(settlement.from);
      const toPerson = getPersonById(settlement.to);
      
      // Convert to display currency
      const convertedAmount = convertForReport(settlement.amount);
      const formattedAmount = Number(convertedAmount.toFixed(2));
      
      // Sanitize strings to prevent HTML entity encoding issues
      const sanitizeString = (str: string) => String(str).replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>');
      
      return {
        From: sanitizeString(fromPerson?.name || ""),
        To: sanitizeString(toPerson?.name || ""),
        Amount: `${getReportCurrencySymbol()} ${formattedAmount}`,
      };
    });

    // Sanitize strings to prevent HTML entity encoding issues
    const sanitizeString = (str: string) => String(str).replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>');
    
    const totalInDisplayCurrency = convertForReport(totalExpenses);
    const summaryData = [
      { Metric: sanitizeString(`Total Expenses (${defaultCurrency})`), Value: `${getReportCurrencySymbol()} ${totalInDisplayCurrency.toFixed(2)}` },
      { Metric: sanitizeString("Total People"), Value: people.length },
      { Metric: sanitizeString("Total Expense Items"), Value: expenses.length },
      { Metric: sanitizeString("Pending Settlements"), Value: pendingSettlementsForReport.length },
      { Metric: sanitizeString("Group Code"), Value: sanitizeString(groupCode) },
    ];

    const wb = XLSX.utils.book_new();
    
    const expenseWs = XLSX.utils.json_to_sheet(expenseData);
    XLSX.utils.book_append_sheet(wb, expenseWs, "Expenses");
    
    if (settlementData.length > 0) {
      const settlementWs = XLSX.utils.json_to_sheet(settlementData);
      XLSX.utils.book_append_sheet(wb, settlementWs, "Settlements");
    }
    
    const summaryWs = XLSX.utils.json_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, summaryWs, "Summary");

    XLSX.writeFile(wb, `SplitEasy_Report_${groupCode}_${new Date().toISOString().split("T")[0]}.xlsx`);
    toast.success("Excel report downloaded!");
  };

  const exportToPDF = () => {
    if (expenses.length === 0) {
      toast.error("No expenses to export");
      return;
    }

    const doc = new jsPDF();
    
    // Helper for PDF amounts in default currency
    const getPdfCurrencySymbol = (): string => {
      const symbols: Record<string, string> = { INR: "Rs.", USD: "$", EUR: "EUR", GBP: "GBP", AED: "AED", SGD: "S$", JPY: "JPY", CAD: "C$", AUD: "A$" };
      return symbols[defaultCurrency] || defaultCurrency;
    };
    const convertForPdf = (amountInINR: number): number => {
      const rate = exchangeRates[defaultCurrency] || 1;
      return amountInINR / rate;
    };
    const totalInDisplayCurrency = convertForPdf(totalExpenses);
    
    doc.setFontSize(20);
    doc.text("SplitEasy - Expense Report".replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>'), 14, 20);
    
    doc.setFontSize(10);
    doc.text(`Group Code: ${groupCode}`.replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>'), 14, 28);
    doc.text(`Generated: ${new Date().toLocaleDateString('en-US')}`.replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>'), 14, 34);
    const sanitizeHeaderText = (text: string) => text.replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>');
    doc.text(sanitizeHeaderText(`Total Expenses: ${getPdfCurrencySymbol()} ${totalInDisplayCurrency.toFixed(2)}`), 14, 40);
    
    doc.setFontSize(14);
    doc.text(sanitizeHeaderText("Expenses"), 14, 52);
    
    const expenseRows = expenses.map((expense) => {
      const payer = getPersonById(expense.paidBy);
      const splitWith = expense.splitInfo.map((s) => getPersonById(s.personId)?.name).join(", ");
      
      // Ensure amount is properly formatted as a number
      const cleanAmount = Number(expense.amount);
      const formattedAmount = isNaN(cleanAmount) ? "0.00" : Number(cleanAmount.toFixed(2)).toString();
      
      // Sanitize strings to prevent HTML entity encoding issues
      const sanitizeString = (str: string) => str.replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>');
      
      return [
        sanitizeString(new Date(expense.date).toLocaleDateString('en-US')),
        sanitizeString(expense.description),
        sanitizeString(`${expense.currency || "INR"} ${formattedAmount}`).replace('₹', 'Rs.'),
        sanitizeString(payer?.name || ""),
        sanitizeString(splitWith),
        sanitizeString(expense.payment_method || "N/A"),
      ];
    });

    autoTable(doc, {
      startY: 56,
      head: [[sanitizeHeaderText("Date"), sanitizeHeaderText("Description"), sanitizeHeaderText("Amount"), sanitizeHeaderText("Paid By"), sanitizeHeaderText("Split With"), sanitizeHeaderText("Method")]],
      body: expenseRows,
      theme: "striped",
      styles: { fontSize: 8 },
      headStyles: { fillColor: [34, 197, 94] },
    });

    const finalY = (doc as any).lastAutoTable.finalY || 56;
    
    const pendingSettlementsForReport = currentSettlements.filter(
      (settlement) => !isSettlementCompleted(settlement)
    );

    if (pendingSettlementsForReport.length > 0) {
      doc.setFontSize(14);
      doc.text(sanitizeHeaderText("Pending Settlements"), 14, finalY + 10);
      
      // Sanitize strings to prevent HTML entity encoding issues
      const sanitizeString = (str: string) => str.replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>');
      
      const settlementRows = pendingSettlementsForReport.map((settlement) => {
        const fromPerson = getPersonById(settlement.from);
        const toPerson = getPersonById(settlement.to);
        
        // Convert to display currency
        const convertedAmount = convertForPdf(settlement.amount);
        const formattedAmount = convertedAmount.toFixed(2);
        
        return [
          sanitizeString(fromPerson?.name || ""),
          sanitizeString(toPerson?.name || ""),
          sanitizeString(`${getPdfCurrencySymbol()} ${formattedAmount}`),
        ];
      });

      autoTable(doc, {
        startY: finalY + 14,
        head: [[sanitizeHeaderText("From"), sanitizeHeaderText("To"), sanitizeHeaderText("Amount")]],
        body: settlementRows,
        theme: "striped",
        styles: { fontSize: 8 },
        headStyles: { fillColor: [34, 197, 94] },
      });
    }

    doc.save(`SplitEasy_Report_${groupCode}_${new Date().toISOString().split("T")[0]}.pdf`);
    toast.success("PDF report downloaded!");
  };

  const getPersonById = (id: string) => people.find((p) => p.id === id);
  const totalExpenses = expenses.reduce((sum, e) => {
    const currency = e.currency || "INR";
    // exchangeRates stores: 1 unit of currency = X INR
    const rate = exchangeRates[currency] || 1;
    const amountInINR = e.amount * rate;
    return sum + amountInINR;
  }, 0);
  const currentSettlements = calculateSettlements();

  // Helper to get currency symbol
  const getCurrencySymbol = (currency: string): string => {
    const symbols: Record<string, string> = {
      INR: "₹",
      USD: "$",
      EUR: "€",
      GBP: "£",
      AED: "د.إ",
      SGD: "S$",
      JPY: "¥",
      CAD: "C$",
      AUD: "A$",
    };
    return symbols[currency] || currency + " ";
  };

  // Convert amount from INR to display currency
  const convertFromINR = (amountInINR: number): number => {
    const rate = exchangeRates[defaultCurrency] || 1;
    return amountInINR / rate;
  };

  // Format amount in the default currency
  const formatAmount = (amountInINR: number): string => {
    const converted = convertFromINR(amountInINR);
    const symbol = getCurrencySymbol(defaultCurrency);
    return `${symbol}${converted.toFixed(2)}`;
  };

  // Total expenses in display currency
  const totalExpensesDisplay = convertFromINR(totalExpenses);

  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
        delayChildren: 0.2,
      },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        type: "spring",
        stiffness: 300,
        damping: 24
      } as any
    }
  };

  const itemVariants2: Variants = {
    hidden: { opacity: 0, x: -20, scale: 0.8 },
    visible: {
      opacity: 1,
      x: 0,
      scale: 1,
      transition: {
        type: "spring",
        stiffness: 500,
        damping: 30
      } as any
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5 transition-colors duration-500">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <motion.div
          animate={{
            scale: [1, 1.2, 1],
            opacity: [0.3, 0.5, 0.3],
          }}
          transition={{
            duration: 8,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="absolute top-20 left-10 w-72 h-72 bg-primary/10 rounded-full blur-3xl"
        />
        <motion.div
          animate={{
            scale: [1, 1.3, 1],
            opacity: [0.2, 0.4, 0.2],
          }}
          transition={{
            duration: 10,
            repeat: Infinity,
            ease: "easeInOut",
            delay: 2,
          }}
          className="absolute bottom-20 right-10 w-96 h-96 bg-accent/10 rounded-full blur-3xl"
        />
      </div>

      <div className="relative z-10 container mx-auto px-4 py-8 max-w-7xl">
        <div className="absolute top-8 right-8 flex gap-2">
          <Button variant="outline" size="icon" onClick={() => setIsCurrencyConverterOpen(true)}>
            <DollarSign className="w-4 h-4 text-foreground" />
          </Button>
          <Button variant="outline" size="icon" onClick={generateQRCode}>
            <QrCode className="w-4 h-4 text-foreground" />
          </Button>
          <Button variant="outline" size="icon" onClick={() => setIsGroupSettingsOpen(true)}>
            <Settings className="w-4 h-4 text-foreground" />
          </Button>
          <ThemeToggle />
        </div>

        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, type: "spring" }}
          className="text-center mb-8"
        >
          <motion.h1
            className="text-5xl md:text-6xl font-bold tracking-tight mb-3"
            initial={{ scale: 0.9 }}
            animate={{ scale: 1 }}
            transition={{ duration: 0.5, type: "spring", stiffness: 200 }}
          >
            <span className="bg-gradient-to-r from-primary via-emerald-400 to-primary bg-clip-text text-transparent">
              SplitEasy
            </span>
          </motion.h1>
          <motion.p
            className="text-muted-foreground text-lg"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
          >
            {groupName ? `${groupName} · Split expenses effortlessly with friends` : "Split expenses effortlessly with friends"}
          </motion.p>
          {groupCode && (
            <motion.p
              className="text-sm text-muted-foreground mt-2"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
            >
              Group Code: <span className="font-mono font-bold text-primary">{groupCode}</span>
              {defaultCurrency !== "INR" && (
                <span className="ml-3">
                  · Currency: <span className="font-medium text-primary">{defaultCurrency}</span>
                </span>
              )}
            </motion.p>
          )}
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="grid lg:grid-cols-3 gap-6"
        >
          <motion.div variants={itemVariants}>
            <Card className="h-full border-0 shadow-xl bg-card/90 backdrop-blur-xl hover:shadow-2xl transition-all duration-500 hover:-translate-y-1">
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Users className="w-5 h-5 text-primary" />
                  People ({people.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Dialog open={isAddPersonOpen} onOpenChange={setIsAddPersonOpen}>
                  <DialogTrigger asChild>
                    <Button className="w-full mb-4 hover:scale-105 transition-transform duration-200" variant="outline">
                      <UserPlus className="w-4 h-4 mr-2" />
                      Add Person
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="backdrop-blur-xl">
                    <DialogHeader>
                      <DialogTitle>Add a new person</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 pt-4">
                      <Input
                        placeholder="Enter name"
                        value={newPersonName}
                        onChange={(e) => setNewPersonName(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && addPerson()}
                        autoFocus
                        className="transition-all duration-200 focus:scale-[1.02]"
                      />
                      <Button onClick={addPerson} className="w-full hover:scale-105 transition-transform duration-200">
                        Add Person
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>

                <div className="space-y-2 max-h-[400px] overflow-y-auto">
                  <AnimatePresence mode="popLayout">
                    {people.map((person, index) => (
                      <motion.div
                        key={person.id}
                        initial={{ opacity: 0, x: -20, scale: 0.8 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={{ opacity: 0, x: 20, scale: 0.8 }}
                        transition={{
                          delay: index * 0.05,
                          type: "spring",
                          stiffness: 500,
                          damping: 30,
                        }}
                        layout
                        className="flex items-center justify-between p-3 rounded-lg bg-secondary/50 hover:bg-secondary/80 transition-all duration-300 group hover:scale-[1.02]"
                      >
                        <div className="flex items-center gap-3">
                          <motion.div
                            whileHover={{ scale: 1.1, rotate: 5 }}
                            className={`w-10 h-10 rounded-full ${person.color} flex items-center justify-center text-white font-semibold text-sm shadow-lg`}
                          >
                            {person.name.charAt(0).toUpperCase()}
                          </motion.div>
                          <span className="font-medium">{person.name}</span>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => removePerson(person.id)}
                          className="opacity-0 group-hover:opacity-100 transition-all duration-200 text-destructive hover:text-destructive hover:scale-110"
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  {people.length === 0 && (
                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="text-center text-muted-foreground py-8"
                    >
                      No people added yet
                    </motion.p>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div variants={itemVariants}>
            <Card className="h-full border-0 shadow-xl bg-card/90 backdrop-blur-xl hover:shadow-2xl transition-all duration-500 hover:-translate-y-1">
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Receipt className="w-5 h-5 text-primary" />
                  Expenses ({expenses.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Dialog
                  open={isAddExpenseOpen}
                  onOpenChange={(open) => {
                    setIsAddExpenseOpen(open);
                    if (!open) resetExpenseForm();
                  }}
                >
                  <DialogTrigger asChild>
                    <Button
                      className="w-full mb-4 hover:scale-105 transition-transform duration-200"
                      disabled={people.length < 2}
                      variant={people.length < 2 ? "secondary" : "default"}
                    >
                      <Receipt className="w-4 h-4 mr-2" />
                      Add Expense
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-2xl backdrop-blur-xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>Add a new expense</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 pt-4">
                      <Textarea
                        placeholder="What was it for?"
                        value={expenseDescription}
                        onChange={(e) => setExpenseDescription(e.target.value)}
                        className="transition-all duration-200 focus:scale-[1.02]"
                      />
                      <Input
                        type="number"
                        placeholder="Amount (₹)"
                        value={expenseAmount}
                        onChange={(e) => setExpenseAmount(e.target.value)}
                        min="0"
                        step="0.01"
                        className="transition-all duration-200 focus:scale-[1.02]"
                      />
                      <Select value={expensePaidBy} onValueChange={setExpensePaidBy}>
                        <SelectTrigger>
                          <SelectValue placeholder="Who paid?" />
                        </SelectTrigger>
                        <SelectContent>
                          {people.map((person) => (
                            <SelectItem key={person.id} value={person.id}>
                              {person.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">Currency</Label>
                          <Select value={expenseCurrency} onValueChange={setExpenseCurrency}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {Object.keys(exchangeRates).map((currency) => (
                                <SelectItem key={currency} value={currency}>
                                  {currency}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-2">
                          <Label className="text-sm font-medium">Payment Method</Label>
                          <Select value={expensePaymentMethod} onValueChange={setExpensePaymentMethod}>
                            <SelectTrigger>
                              <SelectValue placeholder="Select method" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Cash">Cash</SelectItem>
                              <SelectItem value="Card">Card</SelectItem>
                              <SelectItem value="UPI">UPI</SelectItem>
                              <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                              <SelectItem value="Other">Other</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Notes (Optional)</Label>
                        <Textarea
                          placeholder="Add any additional notes..."
                          value={expenseNotes}
                          onChange={(e) => setExpenseNotes(e.target.value)}
                          className="min-h-20"
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">Split mode:</span>
                          <RadioGroup
                            value={splitMode}
                            onValueChange={(v) => {
                              setSplitMode(v as "equal" | "custom");
                              if (v === "equal") {
                                setExpenseSplitInfo((prev) =>
                                  prev.map((s) => ({ ...s, type: "equal" as const, value: undefined }))
                                );
                              }
                            }}
                            className="flex gap-4"
                          >
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="equal" id="equal" />
                              <Label htmlFor="equal">Equal</Label>
                            </div>
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="custom" id="custom" />
                              <Label htmlFor="custom">Custom</Label>
                            </div>
                          </RadioGroup>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">Split between:</span>
                          <Button
                            variant="link"
                            size="sm"
                            onClick={selectAllForSplit}
                            className="text-xs hover:scale-105 transition-transform"
                          >
                            Select All
                          </Button>
                        </div>
                        <div className="space-y-2">
                          {people.map((person) => {
                            const splitInfo = expenseSplitInfo.find((s) => s.personId === person.id);
                            const isSelected = !!splitInfo;

                            return (
                              <div key={person.id} className="p-3 rounded-md bg-secondary/50 space-y-2">
                                <div className="flex items-center space-x-2">
                                  <Checkbox
                                    checked={isSelected}
                                    onCheckedChange={() => toggleSplitPerson(person.id)}
                                  />
                                  <span className="text-sm font-medium">{person.name}</span>
                                </div>

                                {isSelected && splitMode === "custom" && (
                                  <div className="flex gap-2 pl-6">
                                    <Select
                                      value={splitInfo.type}
                                      onValueChange={(v) =>
                                        updateSplitInfo(person.id, v as "equal" | "amount" | "percentage")
                                      }
                                    >
                                      <SelectTrigger className="w-32">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="equal">Equal</SelectItem>
                                        <SelectItem value="amount">Amount</SelectItem>
                                        <SelectItem value="percentage">%</SelectItem>
                                      </SelectContent>
                                    </Select>

                                    {splitInfo.type !== "equal" && (
                                      <Input
                                        type="number"
                                        placeholder={splitInfo.type === "amount" ? "₹" : "%"}
                                        value={splitInfo.value || ""}
                                        onChange={(e) =>
                                          updateSplitInfo(person.id, splitInfo.type, parseFloat(e.target.value))
                                        }
                                        min="0"
                                        step="0.01"
                                        className="flex-1"
                                      />
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <Button
                        onClick={addOrUpdateExpense}
                        className="w-full hover:scale-105 transition-transform duration-200"
                        disabled={
                          !expenseDescription || !expenseAmount || !expensePaidBy || expenseSplitInfo.length === 0
                        }
                      >
                        Add Expense
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>

                <Dialog open={isEditExpenseOpen} onOpenChange={(open) => {
                  setIsEditExpenseOpen(open);
                  if (!open) resetExpenseForm();
                }}>
                  <DialogContent className="max-w-2xl backdrop-blur-xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>Edit expense</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 pt-4">
                      <Textarea
                        placeholder="What was it for?"
                        value={expenseDescription}
                        onChange={(e) => setExpenseDescription(e.target.value)}
                      />
                      <Input
                        type="number"
                        placeholder="Amount (₹)"
                        value={expenseAmount}
                        onChange={(e) => setExpenseAmount(e.target.value)}
                        min="0"
                        step="0.01"
                      />
                      <Select value={expensePaidBy} onValueChange={setExpensePaidBy}>
                        <SelectTrigger>
                          <SelectValue placeholder="Who paid?" />
                        </SelectTrigger>
                        <SelectContent>
                          {people.map((person) => (
                            <SelectItem key={person.id} value={person.id}>
                              {person.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">Currency</Label>
                          <Select value={expenseCurrency} onValueChange={setExpenseCurrency}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {Object.keys(exchangeRates).map((currency) => (
                                <SelectItem key={currency} value={currency}>
                                  {currency}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-2">
                          <Label className="text-sm font-medium">Payment Method</Label>
                          <Select value={expensePaymentMethod} onValueChange={setExpensePaymentMethod}>
                            <SelectTrigger>
                              <SelectValue placeholder="Select method" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Cash">Cash</SelectItem>
                              <SelectItem value="Card">Card</SelectItem>
                              <SelectItem value="UPI">UPI</SelectItem>
                              <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                              <SelectItem value="Other">Other</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Notes (Optional)</Label>
                        <Textarea
                          placeholder="Add any additional notes..."
                          value={expenseNotes}
                          onChange={(e) => setExpenseNotes(e.target.value)}
                          className="min-h-20"
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">Split mode:</span>
                          <RadioGroup
                            value={splitMode}
                            onValueChange={(v) => {
                              setSplitMode(v as "equal" | "custom");
                              if (v === "equal") {
                                setExpenseSplitInfo((prev) =>
                                  prev.map((s) => ({ ...s, type: "equal" as const, value: undefined }))
                                );
                              }
                            }}
                            className="flex gap-4"
                          >
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="equal" id="edit-equal" />
                              <Label htmlFor="edit-equal">Equal</Label>
                            </div>
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="custom" id="edit-custom" />
                              <Label htmlFor="edit-custom">Custom</Label>
                            </div>
                          </RadioGroup>
                        </div>

                        <div className="space-y-2">
                          {people.map((person) => {
                            const splitInfo = expenseSplitInfo.find((s) => s.personId === person.id);
                            const isSelected = !!splitInfo;

                            return (
                              <div key={person.id} className="p-3 rounded-md bg-secondary/50 space-y-2">
                                <div className="flex items-center space-x-2">
                                  <Checkbox
                                    checked={isSelected}
                                    onCheckedChange={() => toggleSplitPerson(person.id)}
                                  />
                                  <span className="text-sm font-medium">{person.name}</span>
                                </div>

                                {isSelected && splitMode === "custom" && (
                                  <div className="flex gap-2 pl-6">
                                    <Select
                                      value={splitInfo.type}
                                      onValueChange={(v) =>
                                        updateSplitInfo(person.id, v as "equal" | "amount" | "percentage")
                                      }
                                    >
                                      <SelectTrigger className="w-32">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="equal">Equal</SelectItem>
                                        <SelectItem value="amount">Amount</SelectItem>
                                        <SelectItem value="percentage">%</SelectItem>
                                      </SelectContent>
                                    </Select>

                                    {splitInfo.type !== "equal" && (
                                      <Input
                                        type="number"
                                        placeholder={splitInfo.type === "amount" ? "₹" : "%"}
                                        value={splitInfo.value || ""}
                                        onChange={(e) =>
                                          updateSplitInfo(person.id, splitInfo.type, parseFloat(e.target.value))
                                        }
                                        min="0"
                                        step="0.01"
                                        className="flex-1"
                                      />
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <Button
                        onClick={addOrUpdateExpense}
                        className="w-full"
                        disabled={
                          !expenseDescription || !expenseAmount || !expensePaidBy || expenseSplitInfo.length === 0
                        }
                      >
                        Update Expense
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>

                {people.length < 2 && (
                  <p className="text-xs text-muted-foreground text-center mb-4">
                    Add at least 2 people to start tracking expenses
                  </p>
                )}

                <div className="space-y-2 max-h-[400px] overflow-y-auto">
                  <AnimatePresence mode="popLayout">
                    {expenses.map((expense, index) => {
                      const payer = getPersonById(expense.paidBy);
                      return (
                        <motion.div
                          key={expense.id}
                          initial={{ opacity: 0, scale: 0.8, y: -10 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.8, y: 10 }}
                          transition={{
                            delay: index * 0.05,
                            type: "spring",
                            stiffness: 500,
                            damping: 30,
                          }}
                          layout
                          className="p-3 rounded-lg bg-secondary/50 hover:bg-secondary/80 transition-all duration-300 group hover:scale-[1.02]"
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-1 flex-wrap">
                                <span className="font-medium">{expense.description}</span>
                                <Badge variant="secondary" className="text-xs font-bold">
                                  {expense.currency || "INR"} {expense.amount.toFixed(2)}
                                </Badge>
                                {expense.payment_method && (
                                  <Badge variant="outline" className="text-xs">
                                    {expense.payment_method}
                                  </Badge>
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                Paid by <span className="font-medium text-foreground">{payer?.name}</span>
                              </div>
                              {expense.notes && (
                                <div className="text-xs text-muted-foreground mt-1 italic">
                                  "{expense.notes}"
                                </div>
                              )}
                              <div className="flex flex-wrap gap-1 mt-2">
                                {expense.splitInfo.map((split) => {
                                  const person = getPersonById(split.personId);
                                  return (
                                    <motion.span
                                      key={split.personId}
                                      whileHover={{ scale: 1.2, rotate: 5 }}
                                      className={`w-6 h-6 rounded-full ${person?.color} flex items-center justify-center text-white text-xs font-semibold shadow-md cursor-pointer`}
                                      title={person?.name}
                                    >
                                      {person?.name.charAt(0).toUpperCase()}
                                    </motion.span>
                                  );
                                })}
                              </div>
                            </div>
                            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-all duration-200">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditExpense(expense);
                                }}
                                className="hover:scale-110 hover:bg-accent"
                              >
                                <Edit className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeExpense(expense.id);
                                }}
                                className="text-destructive hover:text-destructive hover:scale-110 hover:bg-destructive/10"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                  {expenses.length === 0 && (
                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="text-center text-muted-foreground py-8"
                    >
                      No expenses added yet
                    </motion.p>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div variants={itemVariants2}>
            <Card className="h-full border-0 shadow-xl bg-card/90 backdrop-blur-xl hover:shadow-2xl transition-all duration-500 hover:-translate-y-1">
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Calculator className="w-5 h-5 text-primary" />
                    Settlements
                  </CardTitle>
                  <div className="flex gap-2">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={expenses.length === 0}
                          title="Download Report"
                        >
                          <Download className="w-4 h-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={exportToExcel}>
                          <Download className="w-4 h-4 mr-2" />
                          Download Excel
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={exportToPDF}>
                          <Download className="w-4 h-4 mr-2" />
                          Download PDF
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setIsSettlementHistoryOpen(true)}
                      title="View Settlement History"
                    >
                      <History className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <motion.div
                  whileHover={{ scale: 1.02 }}
                  className="mb-6 p-4 rounded-xl bg-gradient-to-br from-primary/10 to-primary/5 border border-primary/20 transition-all duration-300"
                >
                  <p className="text-sm text-muted-foreground mb-1">Total Expenses</p>
                  <motion.p
                    className="text-3xl font-bold text-primary"
                    initial={{ scale: 1 }}
                    animate={{ scale: [1, 1.05, 1] }}
                    transition={{ duration: 0.5 }}
                    key={totalExpensesDisplay}
                  >
                    {formatAmount(totalExpenses)}
                  </motion.p>
                  {defaultCurrency !== "INR" && (
                    <p className="text-xs text-muted-foreground mt-1">
                      ≈ ₹{totalExpenses.toFixed(2)} INR
                    </p>
                  )}
                </motion.div>

                <div className="space-y-3 max-h-[400px] overflow-y-auto">
                  <AnimatePresence mode="popLayout">
                    {currentSettlements.length > 0 ? (
                      currentSettlements.map((settlement, index) => {
                        const fromPerson = getPersonById(settlement.from);
                        const toPerson = getPersonById(settlement.to);
                        const settlementKey = `${settlement.from}-${settlement.to}-${settlement.amount}`;
                        const progress = settlementDragProgress[settlementKey] ?? 0;
                        const isCompleted = settlements.some(
                          (s) =>
                            s.completed &&
                            s.from === settlement.from &&
                            s.to === settlement.to &&
                            Math.abs(s.amount - settlement.amount) < 0.01
                        );

                        return (
                          <motion.div
                            key={settlementKey}
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                            transition={{
                              delay: index * 0.1,
                              type: "spring",
                              stiffness: 300,
                              damping: 25,
                            }}
                            layout
                            className="relative"
                          >
                            <motion.div
                              whileHover={{ scale: 1.03, x: 5 }}
                              className={`flex flex-col gap-3 p-4 rounded-xl border transition-all duration-300 ${
                                isCompleted
                                  ? "bg-secondary/40 border-border/60"
                                  : "bg-gradient-to-r from-destructive/10 to-primary/10 border-border hover:border-primary/50"
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <div className="flex items-center gap-2 flex-1">
                                  <div
                                    className={`w-8 h-8 rounded-full ${fromPerson?.color} flex items-center justify-center text-white text-xs font-semibold shadow-lg`}
                                  >
                                    {fromPerson?.name.charAt(0).toUpperCase()}
                                  </div>
                                  <span className="font-medium text-sm">{fromPerson?.name}</span>
                                </div>
                                <div className="flex flex-col items-center">
                                  <ArrowRight className="w-5 h-5 text-muted-foreground" />
                                  <span className="text-sm font-bold text-primary">
                                    {formatAmount(settlement.amount)}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 flex-1 justify-end">
                                  <span className="font-medium text-sm">{toPerson?.name}</span>
                                  <div
                                    className={`w-8 h-8 rounded-full ${toPerson?.color} flex items-center justify-center text-white text-xs font-semibold shadow-lg`}
                                  >
                                    {toPerson?.name.charAt(0).toUpperCase()}
                                  </div>
                                </div>
                              </div>

                              {isCompleted ? (
                                <div className="flex items-center justify-between text-xs text-muted-foreground">
                                  <span>
                                    Payment completed from{" "}
                                    <span className="font-medium">{fromPerson?.name}</span> to{" "}
                                    <span className="font-medium">{toPerson?.name}</span>
                                  </span>
                                  <motion.span
                                    initial={{ scale: 0.7, opacity: 0 }}
                                    animate={{ scale: 1, opacity: 1 }}
                                    transition={{ type: "spring", stiffness: 400, damping: 20 }}
                                    className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 text-emerald-500 px-2 py-0.5 text-[11px] font-semibold"
                                  >
                                    <Check className="w-3 h-3" />
                                    Paid
                                  </motion.span>
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  <div className="relative h-10 rounded-full bg-background/40 overflow-hidden border border-border/60">
                                    <div
                                      className="absolute inset-y-0 left-0 bg-primary/20"
                                      style={{ width: `${progress * 100}%` }}
                                    />
                                    <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none">
                                      <span className="text-[11px] font-medium text-muted-foreground">
                                        Drag to confirm
                                      </span>
                                    </div>
                                    <motion.div
                                      drag="x"
                                      dragConstraints={{ left: 0, right: 180 }}
                                      dragElastic={0.2}
                                      dragSnapToOrigin
                                      onDrag={(_, info: PanInfo) => {
                                        const raw = info.offset.x;
                                        const clamped = Math.max(0, Math.min(180, raw));
                                        const nextProgress = clamped / 180;
                                        setSettlementDragProgress((prev: Record<string, number>) => ({
                                          ...prev,
                                          [settlementKey]: nextProgress,
                                        }));
                                      }}
                                      onDragEnd={(_, info: PanInfo) => {
                                        if (info.offset.x > 140) {
                                          setSettlementToConfirm(settlement);
                                          setSettlementDragProgress((prev: Record<string, number>) => ({
                                            ...prev,
                                            [settlementKey]: 1,
                                          }));
                                        } else {
                                          setSettlementDragProgress((prev: Record<string, number>) => ({
                                            ...prev,
                                            [settlementKey]: 0,
                                          }));
                                        }
                                      }}
                                      whileHover={{ scale: 1.05 }}
                                      className={`relative z-10 w-8 h-8 rounded-full ${fromPerson?.color} flex items-center justify-center text-white text-xs font-semibold shadow-lg cursor-pointer`}
                                    >
                                      {fromPerson?.name.charAt(0).toUpperCase()}
                                    </motion.div>
                                  </div>
                                  <p className="text-[11px] text-muted-foreground text-center">
                                    Drag {fromPerson?.name}'s icon towards {toPerson?.name} to confirm payment
                                  </p>
                                </div>
                              )}
                            </motion.div>
                          </motion.div>
                        );
                      })
                    ) : expenses.length > 0 ? (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                        className="text-center py-8"
                      >
                        <motion.div
                          animate={{ scale: [1, 1.1, 1] }}
                          transition={{
                            duration: 2,
                            repeat: Infinity,
                          }}
                          className="w-16 h-16 mx-auto mb-4 rounded-full bg-primary/10 flex items-center justify-center"
                        >
                          <span className="text-2xl">✓</span>
                        </motion.div>
                        <p className="text-muted-foreground">Everyone is settled up!</p>
                      </motion.div>
                    ) : (
                      <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="text-center text-muted-foreground py-8"
                      >
                        Add expenses to see settlements
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </motion.div>
      </div>

      <Dialog open={isSettlementHistoryOpen} onOpenChange={setIsSettlementHistoryOpen}>
        <DialogContent className="max-w-2xl backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle>Settlement History</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 max-h-[60vh] overflow-y-auto">
            {settlements.filter((s) => s.completed).length > 0 ? (
              settlements
                .filter((s) => s.completed)
                .map((settlement, index) => {
                  const fromPerson = getPersonById(settlement.from);
                  const toPerson = getPersonById(settlement.to);
                  return (
                    <div
                      key={settlement.id || index}
                      className="flex items-center justify-between p-4 rounded-lg bg-secondary/50"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-full ${fromPerson?.color} flex items-center justify-center text-white text-xs font-semibold`}>
                          {fromPerson?.name.charAt(0).toUpperCase()}
                        </div>
                        <ArrowRight className="w-4 h-4" />
                        <div className={`w-8 h-8 rounded-full ${toPerson?.color} flex items-center justify-center text-white text-xs font-semibold`}>
                          {toPerson?.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-medium">
                            {fromPerson?.name} → {toPerson?.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {settlement.completed_at
                              ? new Date(settlement.completed_at).toLocaleDateString()
                              : ""}
                          </p>
                        </div>
                      </div>
                      <Badge variant="secondary">{formatAmount(settlement.amount)}</Badge>
                    </div>
                  );
                })
            ) : (
              <p className="text-center text-muted-foreground py-8">No settlement history</p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Group settings dialog */}
      <Dialog open={isGroupSettingsOpen} onOpenChange={setIsGroupSettingsOpen}>
        <DialogContent className="max-w-md backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle>Group Settings</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="groupName">Group name</Label>
              <Input
                id="groupName"
                value={groupNameInput}
                onChange={(e) => setGroupNameInput(e.target.value)}
                placeholder="Goa Trip 2025"
              />
            </div>

            <div className="space-y-2">
              <Label>Default currency for new expenses</Label>
              <Select
                value={defaultCurrency}
                onValueChange={(value) => setDefaultCurrency(value)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.keys(exchangeRates).map((currency) => (
                    <SelectItem key={currency} value={currency}>
                      {currency}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Rounding rule for settlements</Label>
              <Select
                value={String(roundingStep)}
                onValueChange={(value) => setRoundingStep(Number(value) as 1 | 5 | 10)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Nearest ₹1</SelectItem>
                  <SelectItem value="5">Nearest ₹5</SelectItem>
                  <SelectItem value="10">Nearest ₹10</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setIsGroupSettingsOpen(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  const trimmedName = groupNameInput.trim() || "My Group";
                  setGroupName(trimmedName);
                  setGroupNameInput(trimmedName);

                  // Persist group name to Supabase if a group exists
                  if (groupId) {
                    const { error } = await supabase
                      .from("groups")
                      .update({ name: trimmedName })
                      .eq("id", groupId);

                    if (error) {
                      toast.error("Failed to update group name");
                    } else {
                      toast.success("Group settings saved");
                    }
                  }

                  // Persist non-critical settings locally per group code
                  if (groupCode) {
                    const key = `spliteasy_settings_${groupCode}`;
                    const payload = {
                      defaultCurrency,
                      roundingStep,
                      groupName: trimmedName,
                    };
                    try {
                      window.localStorage.setItem(key, JSON.stringify(payload));
                    } catch {
                      // Ignore storage errors
                    }
                  }

                  setIsGroupSettingsOpen(false);
                }}
              >
                Save changes
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm settlement payment dialog */}
      <Dialog
        open={!!settlementToConfirm}
        onOpenChange={(open) => {
          if (!open) setSettlementToConfirm(null);
        }}
      >
        <DialogContent className="backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle>Payment confirmation</DialogTitle>
          </DialogHeader>
          {settlementToConfirm && (
            <div className="space-y-4 pt-4">
              <p className="text-sm text-muted-foreground">
                Has{" "}
                <span className="font-medium">
                  {getPersonById(settlementToConfirm.from)?.name}
                </span>{" "}
                paid{" "}
                <span className="font-medium">
                  {getPersonById(settlementToConfirm.to)?.name}
                </span>{" "}
                the amount of{" "}
                <span className="font-semibold">
                  {formatAmount(settlementToConfirm.amount)}
                </span>
                ?
              </p>
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => setSettlementToConfirm(null)}
                >
                  Not yet
                </Button>
                <Button
                  onClick={async () => {
                    if (settlementToConfirm) {
                      await markSettlementComplete(settlementToConfirm);
                    }
                    setSettlementToConfirm(null);
                  }}
                >
                  Yes, payment done
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isQRCodeOpen} onOpenChange={setIsQRCodeOpen}>
        <DialogContent className="backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle>Share Group</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center space-y-4 py-4">
            {qrCodeUrl && (
              <img src={qrCodeUrl} alt="QR Code" className="w-64 h-64 border rounded-lg" />
            )}
            <p className="text-sm text-muted-foreground text-center">
              Scan this QR code to join the group
            </p>
            <p className="text-lg font-mono font-bold">{groupCode}</p>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isCurrencyConverterOpen} onOpenChange={setIsCurrencyConverterOpen}>
        <DialogContent className="backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle>Currency Converter</DialogTitle>
            <p className="text-xs text-muted-foreground">
              {ratesLoading ? "Loading live rates..." : "Using live exchange rates"}
            </p>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <Input
              type="number"
              placeholder="Amount"
              value={currencyAmount}
              onChange={(e) => setCurrencyAmount(e.target.value)}
              min="0"
              step="0.01"
            />
            <div className="grid grid-cols-2 gap-4">
              <Select value={fromCurrency} onValueChange={setFromCurrency}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.keys(exchangeRates).map((currency) => (
                    <SelectItem key={currency} value={currency}>
                      {currency}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={toCurrency} onValueChange={setToCurrency}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.keys(exchangeRates).map((currency) => (
                    <SelectItem key={currency} value={currency}>
                      {currency}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {ratesLastUpdated && (
              <p className="text-xs text-muted-foreground text-center">
                Rates updated: {ratesLastUpdated.toLocaleTimeString()}
              </p>
            )}
            <Button onClick={convertCurrency} className="w-full" disabled={ratesLoading}>
              {ratesLoading ? "Loading rates..." : "Convert"}
            </Button>
            {convertedAmount !== null && (
              <div className="p-4 rounded-lg bg-primary/10 text-center">
                <p className="text-sm text-muted-foreground">Result</p>
                <p className="text-2xl font-bold text-primary">
                  {convertedAmount.toFixed(2)} {toCurrency}
                </p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Join Group Dialog */}
      <Dialog open={isJoiningGroup} onOpenChange={(open) => {
        setIsJoiningGroup(open);
        if (!open) setJoinUserName("");
      }}>
        <DialogContent className="backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle>Join Group</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <p className="text-center">
              You're invited to join <strong>{joinGroupName}</strong>
            </p>
            <div className="space-y-2">
              <Label htmlFor="userName">Enter your name</Label>
              <Input
                id="userName"
                value={joinUserName}
                onChange={(e) => setJoinUserName(e.target.value)}
                placeholder="Your name"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && joinUserName.trim()) {
                    completeJoinGroup(joinUserName.trim());
                  }
                }}
              />
            </div>
            <Button
              onClick={() => {
                if (joinUserName.trim()) {
                  completeJoinGroup(joinUserName.trim());
                }
              }}
              disabled={!joinUserName.trim()}
              className="w-full"
            >
              Join Now
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
