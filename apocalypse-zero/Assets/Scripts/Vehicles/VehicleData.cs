using UnityEngine;

namespace ApocalypseZero.Vehicles
{
    [CreateAssetMenu(menuName = "ApocalypseZero/VehicleData", fileName = "VehicleData")]
    public class VehicleData : ScriptableObject
    {
        public string id = "sedan";
        public string displayName = "Sedan";
        public float maxSpeed = 18f;
        public float acceleration = 8f;
        public float turnRate = 60f;
        public float health = 200f;
        public int seats = 2;
    }
}
