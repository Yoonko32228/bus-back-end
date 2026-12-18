import express from "express";
import Database from "better-sqlite3";
import cors from "cors";
const app = express();
const PORT = 4000;
const db = new Database("bus.db");
app.use(express.json());
app.use(cors());
app.get("/buses", (req, res) => {
  try {
    const buses = db.prepare("SELECT * FROM buses").all();
    res.status(200).json(buses);
  } catch (error) {
    console.error(error);
    res.status(500).json({ errorMessage: "Failed to fetch buses" });
  }
});
app.get("/buses/:id", (req, res) => {
  const id = req.params.id;
  const bus = db.prepare("select * from buses where id = ?").get(id);
  if (!bus) {
    return res.status(404).json({ errorMessage: "Автобус олдсонгүй" });
  }
  return res.status(200).json(bus);
});
app.get("/buses/:id/bookings", (req, res) => {
  const id = req.params.id;

  const bus = db.prepare("SELECT id FROM buses WHERE id = ?").get(id);
  if (!bus) {
    return res.status(404).json({ errorMessage: "Автобус олдсонгүй" });
  }

  const bookings = db
    .prepare(
      `SELECT bookings.id,
              bookings.customer,
              bookings.quantity,
              buses.price * bookings.quantity AS total
       FROM bookings
       JOIN buses ON buses.id = bookings.bus_id
       WHERE bookings.bus_id = ?`,
    )
    .all(id);

  return res.status(200).json(bookings);
});
const findBus = (id) => {
  const bus = db.prepare("SELECT * FROM buses WHERE id = ?").get(id);
  return bus;
};
const buyTicket = db.transaction((id, customer, quantity) => {
  const updated = db
    .prepare("UPDATE buses SET seats = seats - ? WHERE id = ? AND seats >= ?")
    .run(quantity, id, quantity);

  if (updated.changes === 0) return null;
  const result = db
    .prepare(
      "INSERT INTO bookings (bus_id, customer, quantity) VALUES (?, ?, ?)",
    )
    .run(id, customer, quantity);
  return result.lastInsertRowid;
});

app.post("/buses/:id/bookings", (req, res) => {
  const id = req.params.id;
  const { customer, quantity } = req.body ?? {};
  customer =
    typeof req.body?.customer === "string" ? req.body.customer.trim() : "";
  if (!customer) {
    return res.status(400).json({ errorMessage: "Нэрээ бичнэ үү" });
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return res.status(400).json({ errorMessage: "Суудлын тоо буруу байна" });
  }

  const bus = findBus(id);
  if (!bus) {
    return res.status(404).json({ errorMessage: "Автобус олдсонгүй" });
  }
  if (bus.seats < quantity) {
    return res
      .status(409)
      .json({ errorMessage: `Ердөө ${bus.seats} суудал үлдсэн` });
  }

  const bookingId = buyTicket(id, customer, quantity);
  return res.status(201).json({ id: bookingId });
});

const deleteTicket = db.transaction((id) => {
  const booking = db.prepare("SELECT * FROM bookings WHERE id = ?").get(id);
  if (!booking) return null;

  db.prepare("DELETE FROM bookings WHERE id = ?").run(id);
  db.prepare("UPDATE buses SET seats = seats + ? WHERE id = ?").run(
    booking.quantity,
    booking.bus_id,
  );
  return booking;
});

app.delete("/bookings/:id", (req, res) => {
  const booking = deleteTicket(req.params.id);
  if (!booking) {
    return res.status(404).json({ errorMessage: "Захиалга олдсонгүй" });
  }
  return res.status(200).json({ deletedId: booking.id });
});
app.listen(PORT, (error) => {
  if (error) throw error;
  console.log(`http://localhost:${PORT}`);
});
