"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import QRCode from "qrcode";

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

const EXCHANGE_RATES: Record<string, number> = {
  USD: 83.12,
  EUR: 90.45,
  GBP: 105.32,
  INR: 1,
  AED: 22.63,
  SGD: 61.89,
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

  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [expenseDescription, setExpenseDescription] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expensePaidBy, setExpensePaidBy] = useState("");
  const [expenseSplitInfo, setExpenseSplitInfo] = useState<SplitInfo[]>([]);
  const [splitMode, setSplitMode] = useState<"equal" | "custom">("equal");

  const [currencyAmount, setCurrencyAmount] = useState("");
  const [fromCurrency, setFromCurrency] = useState("USD");
  const [toCurrency, setToCurrency] = useState("INR");
  const [convertedAmount, setConvertedAmount] = useState<number | null>(null);

  useEffect(() => {
    initializeGroup();
  }, []);

  useEffect(() => {
    if (groupId) {
      subscribeToChanges();
    }
  }, [groupId]);

  const initializeGroup = async () => {
    const urlParams = new URLSearchParams(window.location.search);
    const code = urlParams.get("group");

    if (code) {
      await joinGroup(code);
    } else {
      await createGroup();
    }
  };

  const createGroup = async () => {
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    const { data, error } = await supabase
      .from("groups")
      .insert({ name: "My Group", code })
      .select()
      .single();

    if (error) {
      toast.error("Failed to create group");
      return;
    }

    setGroupId(data.id);
    setGroupCode(code);
    loadGroupData(data.id);
  };

  const joinGroup = async (code: string) => {
    const { data, error } = await supabase
      .from("groups")
      .select()
      .eq("code", code)
      .single();

    if (error || !data) {
      toast.error("Group not found");
      await createGroup();
      return;
    }

    setGroupId(data.id);
    setGroupCode(code);
    loadGroupData(data.id);
  };

  const loadGroupData = async (gId: string) => {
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
        }))
      );
    }

    if (settlementsData) {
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
      .channel("people_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "people", filter: `group_id=eq.${groupId}` },
        () => loadGroupData(groupId)
      )
      .subscribe();

    const expensesChannel = supabase
      .channel("expenses_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expenses", filter: `group_id=eq.${groupId}` },
        () => loadGroupData(groupId)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(peopleChannel);
      supabase.removeChannel(expensesChannel);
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

    toast.success("Person removed");
  };

  const openEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setExpenseDescription(expense.description);
    setExpenseAmount(expense.amount.toString());
    setExpensePaidBy(expense.paidBy);
    setExpenseSplitInfo(expense.splitInfo);
    setSplitMode(expense.splitInfo.every((s) => s.type === "equal") ? "equal" : "custom");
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

  const updateSplitInfo = (personId: string, type: "equal" | "amount" | "percentage", value?: number) => {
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
      balances[expense.paidBy] += expense.amount;

      const equalSplits = expense.splitInfo.filter((s) => s.type === "equal");
      const customSplits = expense.splitInfo.filter((s) => s.type !== "equal");

      let customTotal = 0;
      customSplits.forEach((s) => {
        if (s.type === "amount" && s.value) {
          customTotal += s.value;
          balances[s.personId] -= s.value;
        } else if (s.type === "percentage" && s.value) {
          const amt = (expense.amount * s.value) / 100;
          customTotal += amt;
          balances[s.personId] -= amt;
        }
      });

      if (equalSplits.length > 0) {
        const remainingAmount = expense.amount - customTotal;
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
        settlementList.push({
          from: debtors[i].id,
          to: creditors[j].id,
          amount: Math.round(amount * 100) / 100,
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
    const url = `${window.location.origin}${window.location.pathname}?group=${groupCode}`;
    try {
      const qrDataUrl = await QRCode.toDataURL(url);
      setQRCodeUrl(qrDataUrl);
      setIsQRCodeOpen(true);
    } catch (err) {
      toast.error("Failed to generate QR code");
    }
  };

  const convertCurrency = () => {
    const amount = parseFloat(currencyAmount);
    if (isNaN(amount)) {
      toast.error("Invalid amount");
      return;
    }

    const fromRate = EXCHANGE_RATES[fromCurrency];
    const toRate = EXCHANGE_RATES[toCurrency];
    const result = (amount / fromRate) * toRate;
    setConvertedAmount(result);
  };

  const getPersonById = (id: string) => people.find((p) => p.id === id);
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const currentSettlements = calculateSettlements();

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
        delayChildren: 0.2,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        type: "spring",
        stiffness: 300,
        damping: 24,
      },
    },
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
            Split expenses effortlessly with friends
          </motion.p>
          {groupCode && (
            <motion.p
              className="text-sm text-muted-foreground mt-2"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
            >
              Group Code: <span className="font-mono font-bold text-primary">{groupCode}</span>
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
                      <Input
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
                      <Input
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
                              <div className="flex items-center gap-2 mb-1">
                                <span className="font-medium">{expense.description}</span>
                                <Badge variant="secondary" className="text-xs font-bold">
                                  ₹{expense.amount.toFixed(2)}
                                </Badge>
                              </div>
                              <div className="text-xs text-muted-foreground">
                                Paid by <span className="font-medium text-foreground">{payer?.name}</span>
                              </div>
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
                              {/* Modified part starts here */}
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
                              {/* Modified part ends here */}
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

          <motion.div variants={itemVariants}>
            <Card className="h-full border-0 shadow-xl bg-card/90 backdrop-blur-xl hover:shadow-2xl transition-all duration-500 hover:-translate-y-1">
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Calculator className="w-5 h-5 text-primary" />
                    Settlements
                  </CardTitle>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setIsSettlementHistoryOpen(true)}
                  >
                    <History className="w-4 h-4" />
                  </Button>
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
                    key={totalExpenses}
                  >
                    ₹{totalExpenses.toFixed(2)}
                  </motion.p>
                </motion.div>

                <div className="space-y-3 max-h-[400px] overflow-y-auto">
                  <AnimatePresence mode="popLayout">
                    {currentSettlements.length > 0 ? (
                      currentSettlements.map((settlement, index) => {
                        const fromPerson = getPersonById(settlement.from);
                        const toPerson = getPersonById(settlement.to);
                        return (
                          <motion.div
                            key={`${settlement.from}-${settlement.to}`}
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
                              className="flex items-center gap-3 p-4 rounded-xl bg-gradient-to-r from-destructive/10 to-primary/10 border border-border hover:border-primary/50 transition-all duration-300 cursor-pointer"
                            >
                              <div className="flex items-center gap-2 flex-1">
                                <motion.div
                                  whileHover={{ scale: 1.2, rotate: 10 }}
                                  className={`w-8 h-8 rounded-full ${fromPerson?.color} flex items-center justify-center text-white text-xs font-semibold shadow-lg`}
                                >
                                  {fromPerson?.name.charAt(0).toUpperCase()}
                                </motion.div>
                                <span className="font-medium text-sm">{fromPerson?.name}</span>
                              </div>
                              <div className="flex flex-col items-center">
                                <motion.div
                                  animate={{ x: [0, 5, 0] }}
                                  transition={{
                                    duration: 1.5,
                                    repeat: Infinity,
                                    ease: "easeInOut",
                                  }}
                                >
                                  <ArrowRight className="w-5 h-5 text-muted-foreground" />
                                </motion.div>
                                <span className="text-sm font-bold text-primary">
                                  ₹{settlement.amount.toFixed(2)}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 flex-1 justify-end">
                                <span className="font-medium text-sm">{toPerson?.name}</span>
                                <motion.div
                                  whileHover={{ scale: 1.2, rotate: -10 }}
                                  className={`w-8 h-8 rounded-full ${toPerson?.color} flex items-center justify-center text-white text-xs font-semibold shadow-lg`}
                                >
                                  {toPerson?.name.charAt(0).toUpperCase()}
                                </motion.div>
                              </div>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => markSettlementComplete(settlement)}
                                className="absolute -right-2 -top-2 h-7 w-7 rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
                              >
                                <Check className="w-4 h-4" />
                              </Button>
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
                          transition={{ duration: 2, repeat: Infinity }}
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
                      <Badge variant="secondary">₹{settlement.amount.toFixed(2)}</Badge>
                    </div>
                  );
                })
            ) : (
              <p className="text-center text-muted-foreground py-8">No settlement history</p>
            )}
          </div>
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
                  {Object.keys(EXCHANGE_RATES).map((currency) => (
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
                  {Object.keys(EXCHANGE_RATES).map((currency) => (
                    <SelectItem key={currency} value={currency}>
                      {currency}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={convertCurrency} className="w-full">
              Convert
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
    </div>
  );
}