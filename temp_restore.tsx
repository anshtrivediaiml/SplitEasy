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

    // Optimistically update UI
    setPeople((prev) => prev.filter((p) => p.id !== id));
    toast.success("Person removed");
  };

  const openEditExpense = (expense: Expense) => {
    // ... existing code ...
  }
}