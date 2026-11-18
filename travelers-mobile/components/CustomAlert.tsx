// import { Modal, View, Text, TouchableOpacity } from "react-native";

// interface CustomAlertProps {
//   visible: boolean;
//   title: string;
//   message: string;
//   onClose: () => void;
// }

// export default function CustomAlert({ visible, title, message, onClose }: CustomAlertProps) {
//   return (
//     <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
//       <View className="flex-1 justify-center items-center bg-black/40 px-6">
//         <View className="bg-white w-full max-w-sm rounded-2xl p-6 shadow-xl">
//           {/* Title */}
//           <Text
//             className="text-[#1a4a35] text-xl mb-2"
//             style={{ fontFamily: "Georgia", fontWeight: "bold" }}
//           >
//             {title}
//           </Text>
          
//           {/* Message */}
//           <Text className="text-[#1a4a35]/80 text-base mb-8">
//             {message}
//           </Text>

//           {/* OK Button */}
//           <View className="flex-row justify-end">
//             <TouchableOpacity onPress={onClose} activeOpacity={0.6} className="px-4 py-2">
//               <Text
//                 className="text-[#c9a96e] text-base font-bold tracking-widest uppercase"
//                 style={{ fontFamily: "Georgia" }}
//               >
//                 OK
//               </Text>
//             </TouchableOpacity>
//           </View>
//         </View>
//       </View>
//     </Modal>
//   );
// }